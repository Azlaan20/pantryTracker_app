"use client";
import { useEffect, useState, useRef } from "react";
import { auth, firestore } from "../firebase";
import { change, move, normalize } from "../inventory.mjs";
import {
  browserLocalPersistence,
  setPersistence,
  onAuthStateChanged,
  signOut,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
} from "firebase/auth";
import { collection, onSnapshot } from "firebase/firestore";

export default function Home() {
  const [user, set] = useState(undefined),
    [dark, toggle] = useState(false),
    [err, error] = useState("");
  useEffect(
    () =>
      onAuthStateChanged(auth, set, () =>
        error("Unable to restore session. Reload to retry."),
      ),
    [],
  );
  return (
    <main className={dark ? "dark" : ""}>
      <header>
        <strong>Pantry Tracker</strong>
        <button className="secondary" onClick={() => toggle(!dark)}>
          {dark ? "Light" : "Dark"} mode
        </button>
        {user && (
          <button
            onClick={() =>
              signOut(auth).catch(() => error("Logout failed. Retry."))
            }
          >
            Logout
          </button>
        )}
      </header>
      {err && <p role="alert">{err}</p>}
      {user === undefined ? (
        "Checking session…"
      ) : user ? (
        <Pantry key={user.uid} uid={user.uid} />
      ) : (
        <Login />
      )}
    </main>
  );
}
function Login() {
  const [signup, switchMode] = useState(false),
    [err, error] = useState(""),
    [busy, wait] = useState(false);
  const title = signup ? "Sign Up" : "Login";
  async function submit(e) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    wait(true);
    error("");
    try {
      await setPersistence(auth, browserLocalPersistence);
      await (
        signup ? createUserWithEmailAndPassword : signInWithEmailAndPassword
      )(auth, data.get("email").trim(), data.get("password"));
    } catch (e) {
      error(
        e.code === "auth/too-many-requests"
          ? "Too many attempts. Try later."
          : "Could not continue. Check your email, password and connection.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <section className="login">
      <h1>{title}</h1>
      <form onSubmit={submit}>
        <input
          name="email"
          aria-label="Email"
          placeholder="Email"
          type="email"
          autoComplete="email"
          required
          maxLength={254}
        />
        <input
          name="password"
          aria-label="Password"
          placeholder="Password"
          type="password"
          autoComplete={signup ? "new-password" : "current-password"}
          required
          minLength={signup ? 6 : 1}
          maxLength={4096}
        />
        {err && <p role="alert">{err}</p>}
        <button disabled={busy}>{title}</button>
        <button
          type="button"
          className="secondary"
          disabled={busy}
          onClick={() => {
            switchMode(!signup);
            error("");
          }}
        >
          {signup ? "Already have an account?" : "Create an account"}
        </button>
      </form>
    </section>
  );
}
function Pantry({ uid }) {
  const [items, set] = useState(null),
    [search, filter] = useState(""),
    [err, error] = useState(""),
    [busy, wait] = useState(false),
    [order, sort] = useState([]);
  const modal = useRef(),
    key = "pantry-order:" + uid;
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (Array.isArray(saved)) sort(saved);
    } catch {}
    return onSnapshot(
      collection(firestore, "users", uid, "inventory"),
      (s) =>
        set(s.docs.map((d) => ({ name: d.id, quantity: d.data().quantity }))),
      () => {
        set([]);
        error("Cannot load inventory. Reload to retry.");
      },
    );
  }, [uid, key]);
  const all = (items || [])
    .map((i) => i.name)
    .sort(
      (a, b) =>
        (order.indexOf(a) < 0 ? Infinity : order.indexOf(a)) -
        (order.indexOf(b) < 0 ? Infinity : order.indexOf(b)),
    );
  const visible = all.filter((n) =>
    n.toLowerCase().includes(search.trim().toLowerCase()),
  );
  function reorder(a, b) {
    const next = move(all, visible, a, b);
    sort(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      error("This order will last until reload.");
    }
  }
  async function update(name, delta, form) {
    error("");
    wait(true);
    try {
      await change(firestore, uid, normalize(name), delta);
      if (form) {
        form.reset();
        modal.current.close();
        filter("");
      }
    } catch (e) {
      error(
        e.code
          ? "Could not update inventory. Check your connection and retry."
          : e.message,
      );
    } finally {
      wait(false);
    }
  }
  return (
    <section>
      <h1>Inventory Items</h1>
      <div className="tools">
        <button
          onClick={() => {
            error("");
            modal.current.showModal();
          }}
        >
          Add New Item
        </button>
        <input
          style={{ flex: "1 1 180px" }}
          type="search"
          aria-label="Search"
          placeholder="Search..."
          value={search}
          onChange={(e) => filter(e.target.value)}
        />
      </div>
      {err && <p role="alert">{err}</p>}
      <dialog ref={modal} aria-label="Add Item">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = e.currentTarget;
            update(f.itemName.value, Number(f.quantity.value), f);
          }}
        >
          <h2>Add Item</h2>
          <input
            name="itemName"
            aria-label="Item"
            placeholder="Item"
            required
            maxLength={80}
          />
          <label>
            Quantity
            <input
              name="quantity"
              type="number"
              min="1"
              max="999999"
              step="1"
              required
              defaultValue="1"
            />
          </label>
          {err && <p role="alert">{err}</p>}
          <button disabled={busy}>Add</button>
          <button
            className="secondary"
            type="button"
            onClick={() => modal.current.close()}
          >
            Cancel
          </button>
        </form>
      </dialog>
      {!items ? (
        "Loading…"
      ) : !visible.length ? (
        <p>{items.length ? "No matching items" : "Your pantry is empty"}</p>
      ) : (
        <ul>
          {visible.map((name, i) => (
            <li
              key={name}
              draggable
              onDragStart={(e) => e.dataTransfer.setData("text/plain", name)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                reorder(e.dataTransfer.getData("text/plain"), name);
              }}
            >
              <button
                className="secondary"
                aria-label={"Move up " + name}
                disabled={!i}
                onClick={() => reorder(name, visible[i - 1])}
              >
                ↑
              </button>
              <span>
                {name}
                <small>
                  Quantity: {items.find((x) => x.name === name).quantity}
                </small>
              </span>
              <button
                aria-label={"Increase " + name}
                onClick={() => update(name, 1)}
              >
                +
              </button>
              <button
                className="secondary"
                aria-label={"Decrease " + name}
                onClick={() => update(name, -1)}
              >
                −
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
