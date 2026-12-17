import { initializeApp, getApps } from "firebase/app";
import { getAuth, connectAuthEmulator } from "firebase/auth";
import { getFirestore, connectFirestoreEmulator } from "firebase/firestore";
const firebaseConfig = {
  apiKey: "AIzaSyAgRcp2tShVPuAaO4t-BQ-jCjFoj1Jdl74",
  authDomain: "inventory-management-59738.firebaseapp.com",
  projectId: "inventory-management-59738",
  storageBucket: "inventory-management-59738.appspot.com",
  messagingSenderId: "1096655244136",
  appId: "1:1096655244136:web:ada9c9906abf76561a64dd",
  measurementId: "G-XWHSLEJS6H",
};
const demo = process.env.NEXT_PUBLIC_EMULATORS === "1";
const app =
  getApps()[0] ||
  initializeApp(
    demo ? { projectId: "demo-pantry", apiKey: "demo-key" } : firebaseConfig,
  );
export const auth = getAuth(app);
export const firestore = getFirestore(app);
if (demo && typeof window !== "undefined" && !globalThis.pantryEmulators) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(firestore, "127.0.0.1", 8080);
  globalThis.pantryEmulators = true;
}
