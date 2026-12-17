import test from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { initializeApp, deleteApp } from "firebase/app";
import {
  getAuth,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
} from "firebase/auth";
import { getFirestore, connectFirestoreEmulator } from "firebase/firestore";
const assertFails = (p) => assert.rejects(p, { code: "permission-denied" });
import {
  getDoc,
  setDoc,
  deleteDoc,
  doc,
  getDocs,
  collection,
} from "firebase/firestore";
import { change } from "../inventory.mjs";
test("owner CRUD, validation, concurrency and isolation", async (t) => {
  async function client(name) {
    const app = initializeApp(
      { projectId: "demo-pantry", apiKey: "demo" },
      name,
    );
    t.after(() => deleteApp(app));
    const auth = getAuth(app);
    connectAuthEmulator(auth, "http://127.0.0.1:9099", {
      disableWarnings: true,
    });
    const db = getFirestore(app);
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
    if (name !== "guest")
      await createUserWithEmailAndPassword(
        auth,
        crypto.randomUUID() + "@example.com",
        crypto.randomUUID(),
      );
    return [db, auth.currentUser?.uid];
  }
  const [a, uid] = await client("alice"),
    [b, bid] = await client("bob"),
    [guest] = await client("guest");
  const path = "users/" + uid + "/inventory/Rice";
  await Promise.all([change(a, uid, "Rice", 1), change(a, uid, "Rice", 1)]);
  assert.equal((await getDoc(doc(a, path))).data().quantity, 2);
  await change(b, bid, "Rice", 5);
  for (const other of [b, guest]) {
    await assertFails(getDoc(doc(other, path)));
    await assertFails(
      getDocs(collection(other, "users/" + uid + "/inventory")),
    );
    await assertFails(setDoc(doc(other, path), { quantity: 4 }));
    await assertFails(deleteDoc(doc(other, path)));
  }
  for (const value of [0, -1, 1.5, 1000000, "1", null])
    await assertFails(setDoc(doc(a, path), { quantity: value }));
  await assertFails(setDoc(doc(a, path), { quantity: 1, extra: true }));
  for (const name of [" ", " a", "a ", "a".repeat(81)])
    await assertFails(
      setDoc(doc(a, "users/" + uid + "/inventory", name), { quantity: 1 }),
    );
  await assertFails(getDoc(doc(a, "inventory/Rice")));
  await assertFails(getDoc(doc(a, "pantryBackups/Rice")));
  await change(a, uid, "Rice", -1);
  await change(a, uid, "Rice", -1);
  assert.equal((await getDoc(doc(a, path))).exists(), false);
});
