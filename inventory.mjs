import { doc, runTransaction } from "firebase/firestore";
export function normalize(raw) {
  if (typeof raw !== "string") throw Error("Enter an item name.");
  const name = raw.trim();
  if (
    !name ||
    name.length > 80 ||
    /[/\x00-\x1f\x7f]|^\.{1,2}$|^__.*__$/.test(name)
  )
    throw Error(
      "Use 1–80 characters without slashes, reserved names or control characters.",
    );
  return name;
}
export function change(db, uid, raw, delta) {
  const ref = doc(db, "users", uid, "inventory", normalize(raw));
  if (!Number.isInteger(delta) || !delta || delta < -1 || delta > 999999)
    throw Error("Invalid quantity.");
  return runTransaction(db, async (tx) => {
    const snapshot = await tx.get(ref);
    if (!snapshot.exists() && delta < 0) return;
    const quantity = (snapshot.exists() ? snapshot.data().quantity : 0) + delta;
    if (!Number.isSafeInteger(quantity) || quantity < 0 || quantity > 999999)
      throw Error("Quantity limit reached.");
    if (quantity === 0) tx.delete(ref);
    else tx.set(ref, { quantity });
  });
}
export function move(all, visible, from, to) {
  const copy = visible.slice();
  if (!copy.includes(from) || !copy.includes(to)) return all;
  const target = copy.indexOf(to);
  copy.splice(copy.indexOf(from), 1);
  copy.splice(target, 0, from);
  let i = 0;
  return all.map((x) => (visible.includes(x) ? copy[i++] : x));
}
