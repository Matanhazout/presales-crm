// Firebase: authentication (email + password) and Firestore data.
import { initializeApp } from "firebase/app";
import {
  connectAuthEmulator, createUserWithEmailAndPassword, getAuth, onAuthStateChanged,
  sendPasswordResetEmail, signInWithEmailAndPassword, signOut,
} from "firebase/auth";
import {
  collection, connectFirestoreEmulator, doc, getDoc, getFirestore, limit, onSnapshot, orderBy, query,
  serverTimestamp, updateDoc, where, writeBatch, deleteDoc,
} from "firebase/firestore";
import { FIREBASE_CONFIG, STATUSES, USE_EMULATOR } from "./config.js";

const app = initializeApp(USE_EMULATOR ? { apiKey: "demo-key", projectId: "demo-presales-crm", authDomain: "localhost" } : FIREBASE_CONFIG);
export const auth = getAuth(app);
const db = getFirestore(app);
if (USE_EMULATOR) {
  connectAuthEmulator(auth, `http://${location.hostname}:9099`, { disableWarnings: true });
  connectFirestoreEmulator(db, location.hostname, 8080);
}

// ---------- helpers ----------
const iso = (ts) => (ts?.toDate ? ts.toDate().toISOString() : ts ?? null);
const SNAP = { serverTimestamps: "estimate" };
const fromSnap = (d) => {
  const x = d.data(SNAP);
  const out = { id: d.id };
  for (const [k, v] of Object.entries(x)) out[k] = v?.toDate ? iso(v) : v;
  return out;
};
const clean = (v, max) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

const AUTH_ERRORS = {
  "auth/invalid-credential": "מייל או סיסמה שגויים",
  "auth/wrong-password": "מייל או סיסמה שגויים",
  "auth/user-not-found": "מייל או סיסמה שגויים",
  "auth/email-already-in-use": "המייל כבר רשום. נסו להתחבר",
  "auth/weak-password": "סיסמה חלשה מדי (לפחות 8 תווים)",
  "auth/invalid-email": "כתובת מייל לא תקינה",
  "auth/too-many-requests": "יותר מדי ניסיונות. נסו שוב בעוד כמה דקות",
  "auth/network-request-failed": "אין חיבור לאינטרנט",
};
export const authMessage = (e) => AUTH_ERRORS[e?.code] ?? e?.message ?? "שגיאה";

// ---------- auth ----------
export const watchAuth = (cb) => onAuthStateChanged(auth, cb);
export const login = (email, password) => signInWithEmailAndPassword(auth, email.trim(), password);
export const logout = () => signOut(auth);
export const resetPassword = (email) => sendPasswordResetEmail(auth, email.trim());

/** Is there already an admin? (decides whether sign-up makes the first admin) */
export const isSetUp = async () => (await getDoc(doc(db, "meta", "setup"))).exists();

/** Creates the account and its profile. First user ever → admin; everyone else → waits for approval. */
export async function signUp(name, email, password) {
  const first = !(await isSetUp());
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const batch = writeBatch(db);
  batch.set(doc(db, "users", cred.user.uid), {
    name: name.trim().slice(0, 100),
    email: cred.user.email,
    role: first ? "admin" : "pending",
    created_at: serverTimestamp(),
  });
  if (first) batch.set(doc(db, "meta", "setup"), { at: serverTimestamp() });
  await batch.commit();
}

/** Live profile of the signed-in user (role changes apply immediately). */
// Skips local, not-yet-saved snapshots: right after sign-up the security rules can only see
// the profile once the server has it, so loading data any earlier would be refused.
export const watchProfile = (uid, cb, onError) =>
  onSnapshot(
    doc(db, "users", uid),
    { includeMetadataChanges: true },
    (d) => {
      if (d.metadata.hasPendingWrites) return;
      cb(d.exists() ? fromSnap(d) : null);
    },
    onError,
  );

// ---------- live data ----------
export const watchUsers = (cb, onError) =>
  onSnapshot(query(collection(db, "users"), orderBy("created_at")), (s) => cb(s.docs.map(fromSnap)), onError);

export const watchCustomers = (cb, onError) =>
  onSnapshot(query(collection(db, "customers"), orderBy("updated_at", "desc")), (s) => cb(s.docs.map(fromSnap)), onError);

export const watchUpdates = (cb, onError, max = 300) =>
  onSnapshot(query(collection(db, "updates"), orderBy("at", "desc"), limit(max)), (s) => cb(s.docs.map(fromSnap), s), onError);

/** All updates of one customer, newest first (sorted here, so no composite index is needed). */
export const watchCustomerUpdates = (customerId, cb, onError) =>
  onSnapshot(
    query(collection(db, "updates"), where("customer_id", "==", customerId)),
    (s) => cb(s.docs.map(fromSnap).sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""))),
    onError,
  );

// ---------- writes ----------
function customerFields(form) {
  const value = form.value === "" || form.value == null ? null : Number(form.value);
  return {
    company: clean(form.company, 200) ?? "",
    contact_name: clean(form.contact_name, 100),
    phone: clean(form.phone, 30),
    email: clean(form.email, 200),
    value: Number.isFinite(value) ? value : null,
    next_step: clean(form.next_step, 300),
    next_step_date: clean(form.next_step_date, 10),
    notes: clean(form.notes, 5000),
    owner: form.owner || null,
  };
}

function logUpdate(batch, user, customerId, company, kind, extra = {}) {
  batch.set(doc(collection(db, "updates")), {
    customer_id: customerId,
    company,
    kind,
    from: extra.from ?? null,
    to: extra.to ?? null,
    text: extra.text ?? null,
    by: user.id,
    by_name: user.name,
    at: serverTimestamp(),
  });
}

export async function createCustomer(user, form) {
  const fields = customerFields(form);
  if (!fields.company) throw new Error("שם חברה חובה");
  const status = form.status || STATUSES[0].name;
  const ref = doc(collection(db, "customers"));
  const batch = writeBatch(db);
  batch.set(ref, {
    ...fields,
    status,
    created_by: user.id,
    created_at: serverTimestamp(),
    updated_at: serverTimestamp(),
    status_changed_at: serverTimestamp(),
  });
  logUpdate(batch, user, ref.id, fields.company, "created", { to: status });
  await batch.commit();
  return ref.id;
}

export async function updateCustomer(id, form) {
  const fields = customerFields(form);
  if (!fields.company) throw new Error("שם חברה חובה");
  await updateDoc(doc(db, "customers", id), { ...fields, updated_at: serverTimestamp() });
}

export async function changeStatus(user, customer, status) {
  if (status === customer.status) return;
  const batch = writeBatch(db);
  batch.update(doc(db, "customers", customer.id), {
    status,
    status_changed_at: serverTimestamp(),
    updated_at: serverTimestamp(),
  });
  logUpdate(batch, user, customer.id, customer.company, "status", { from: customer.status, to: status });
  await batch.commit();
}

export async function addNote(user, customer, text) {
  const t = clean(text, 2000);
  if (!t) return;
  const batch = writeBatch(db);
  batch.update(doc(db, "customers", customer.id), { updated_at: serverTimestamp() });
  logUpdate(batch, user, customer.id, customer.company, "note", { text: t });
  await batch.commit();
}

export const deleteCustomer = (id) => deleteDoc(doc(db, "customers", id));

export const setRole = (uid, role) => updateDoc(doc(db, "users", uid), { role });
export const setName = (uid, name) => updateDoc(doc(db, "users", uid), { name: name.trim().slice(0, 100) });
