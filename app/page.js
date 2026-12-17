"use client";
import { useEffect, useState, useRef } from "react";
import { auth, firestore } from "../firebase";
import { change, move, normalize } from "../inventory.mjs";
import {
  browserLocalPersistence,
  sendPasswordResetEmail,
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
  const [mode, setMode] = useState("login"),
    [busy, setBusy] = useState(false),
    [err, setError] = useState(""),
    [notice, setNotice] = useState("");
  const signup = mode === "signup",
    reset = mode === "reset";
  const title = reset ? "Reset password" : signup ? "Sign Up" : "Login";
  function switchMode(next) {
    setMode(next);
    setError("");
    setNotice("");
  }
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const email = data.get("email").trim();
    const sent =
      "If an account exists, check your inbox and spam folder for a password reset link.";
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (reset) {
        await sendPasswordResetEmail(auth, email);
        setNotice(sent);
        return;
      }
      await setPersistence(auth, browserLocalPersistence);
      await (
        signup ? createUserWithEmailAndPassword : signInWithEmailAndPassword
      )(auth, email, data.get("password"));
    } catch (e) {
      if (reset && e.code === "auth/user-not-found") {
        setNotice(sent);
        return;
      }
      const invalid =
        "Email or password incorrect. Try again or choose Forgot password?";
      const messages = {
        "auth/invalid-credential": invalid,
        "auth/invalid-login-credentials": invalid,
        "auth/wrong-password": invalid,
        "auth/user-not-found": invalid,
        "auth/email-already-in-use":
          "This email is already registered. Log in or choose Forgot password?",
        "auth/weak-password": "Use at least six characters for your password.",
        "auth/password-does-not-meet-requirements":
          "Choose a stronger password with uppercase and lowercase letters, numbers and symbols.",
        "auth/invalid-email": "Enter a valid email address.",
        "auth/too-many-requests":
          "Too many attempts. Wait a while before trying again.",
        "auth/network-request-failed":
          "Check your internet connection and try again.",
        "auth/web-storage-unsupported":
          "Allow site storage in your browser and retry.",
        "auth/user-disabled": "This account is disabled. Contact support.",
      };
      setError(
        messages[e.code] ||
          (reset
            ? "Unable to request a reset. Please try again later."
            : "Authentication is unavailable. Try again later."),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="login">
      <h1>{title}</h1>
      <form onSubmit={submit}>
        <input
          name="email"
          placeholder="Email"
          aria-label="Email"
          type="email"
          autoComplete="email"
          required
          maxLength={254}
          readOnly={busy}
        />
        {!reset && (
          <input
            key={mode}
            name="password"
            placeholder="Password"
            aria-label="Password"
            type="password"
            autoComplete={signup ? "new-password" : "current-password"}
            required
            minLength={signup ? 6 : 1}
            maxLength={4096}
            readOnly={busy}
          />
        )}
        {err && <p role="alert">{err}</p>}
        {notice && <p role="status">{notice}</p>}
        <button disabled={busy || !!notice}>
          {busy ? "Please wait…" : reset ? "Send reset link" : title}
        </button>
        {!reset && (
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={() => switchMode("reset")}
          >
            Forgot password?
          </button>
        )}
        <button
          type="button"
          className="secondary"
          disabled={busy}
          onClick={() => switchMode(mode === "login" ? "signup" : "login")}
        >
          {reset
            ? "Back to login"
            : signup
              ? "Already have an account?"
              : "Create an account"}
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
