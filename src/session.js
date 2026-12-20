// Username + password login for a static site (no server).
//
// The admin creates ONE GitHub access key (fine-grained token, limited to the CRM repos).
// users.json (public, in the site repo) holds, for every CRM user, that key encrypted
// with the user's own password (PBKDF2-SHA256 600k → AES-GCM-256). Logging in = decrypting it.
// A wrong password simply fails to decrypt. Passwords are never stored anywhere.
import { SITE_REPO } from "./config.js";

const ITERATIONS = 600_000;
const USERS_PATH = "users.json";
const SESSION_KEY = "crm_session";
export const MIN_PASSWORD = 10;

const enc = new TextEncoder();
const dec = new TextDecoder();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function deriveKey(password, salt, iterations) {
  const base = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

/** Encrypts the GitHub key for one user. The username is bound in as AAD so entries cannot be swapped. */
export async function makeUserEntry({ username, name, role }, password, githubKey) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt, ITERATIONS);
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: enc.encode(username.toLowerCase()) },
    key,
    enc.encode(JSON.stringify({ githubKey })),
  );
  return { username: username.toLowerCase(), name, role, iterations: ITERATIONS, salt: b64(salt), iv: b64(iv), data: b64(data) };
}

async function openUserEntry(entry, password) {
  const key = await deriveKey(password, unb64(entry.salt), entry.iterations);
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: unb64(entry.iv), additionalData: enc.encode(entry.username) },
    key,
    unb64(entry.data),
  );
  return JSON.parse(dec.decode(plain)).githubKey;
}

// ---------- users.json (read without login, written with the GitHub key) ----------
const contentsUrl = `https://api.github.com/repos/${SITE_REPO}/contents/${USERS_PATH}`;

/** Returns { users, sha } — users is [] on first run. */
export async function loadUsers(githubKey) {
  const res = await fetch(`${contentsUrl}?ref=main&t=${Date.now()}`, {
    headers: {
      Accept: "application/vnd.github+json",
      ...(githubKey ? { Authorization: `Bearer ${githubKey}` } : {}),
    },
    cache: "no-store",
  });
  if (res.status === 404) return { users: [], sha: null };
  if (!res.ok) throw new Error(res.status === 403 ? "יותר מדי ניסיונות כניסה מהרשת הזו. נסו שוב בעוד כמה דקות" : `GitHub ${res.status}`);
  const file = await res.json();
  const text = dec.decode(Uint8Array.from(atob(file.content.replace(/\n/g, "")), (c) => c.charCodeAt(0)));
  return { users: JSON.parse(text).users ?? [], sha: file.sha };
}

/** Writes users.json back to the site repo (a commit made with the GitHub key). */
export async function saveUsers(users, sha, githubKey, message) {
  const json = JSON.stringify({ version: 1, users }, null, 2) + "\n";
  const bytes = enc.encode(json);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  const res = await fetch(contentsUrl, {
    method: "PUT",
    headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${githubKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ message, content: btoa(bin), branch: "main", ...(sha ? { sha } : {}) }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.message || `GitHub ${res.status}`);
  return data.content.sha;
}

// ---------- session ----------
export async function login(username, password) {
  const { users } = await loadUsers();
  const entry = users.find((u) => u.username === username.trim().toLowerCase());
  if (!entry) throw new Error("שם משתמש או סיסמה שגויים");
  let githubKey;
  try {
    githubKey = await openUserEntry(entry, password);
  } catch {
    throw new Error("שם משתמש או סיסמה שגויים");
  }
  return { username: entry.username, name: entry.name, isAdmin: entry.role === "admin", githubKey };
}

/** Saves the session for this tab, or on this device when `remember` is set. */
export function storeSession(session, remember) {
  const s = JSON.stringify(session);
  if (remember) localStorage.setItem(SESSION_KEY, s);
  else sessionStorage.setItem(SESSION_KEY, s);
}

export function readSession() {
  const s = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY);
  try {
    return s ? JSON.parse(s) : null;
  } catch {
    return null;
  }
}

export function clearSession() {
  sessionStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(SESSION_KEY);
}

export const getGithubKey = () => readSession()?.githubKey ?? null;
