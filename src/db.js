// Firebase: authentication (email + password) and Firestore data.
import { initializeApp } from "firebase/app";
import {
  connectAuthEmulator, createUserWithEmailAndPassword, getAuth, onAuthStateChanged,
  sendPasswordResetEmail, signInWithEmailAndPassword, signOut,
} from "firebase/auth";
import {
  collection, connectFirestoreEmulator, doc, getDoc, getFirestore, limit, onSnapshot, orderBy, query,
  serverTimestamp, setDoc, updateDoc, where, writeBatch, deleteDoc,
} from "firebase/firestore";
import { FIREBASE_CONFIG, STATUSES, USE_EMULATOR } from "./config.js";
import { isPhone, statusList } from "./format.js";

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

/**
 * Creates the account and its profile. The very first user ever → admin.
 * Everyone else must have been invited (invites/{email}); the role comes from the invite.
 * An email that wasn't invited is refused (and the half-created login is removed).
 */
export async function signUp(name, email, password) {
  const first = !(await isSetUp());
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const em = cred.user.email.toLowerCase();
  const batch = writeBatch(db);
  try {
    let role = "admin";
    if (!first) {
      const inv = await getDoc(doc(db, "invites", em)).catch(() => null);
      if (!inv?.exists() || inv.data().used_by) throw new Error("NOT_INVITED");
      role = inv.data().role;
      batch.update(doc(db, "invites", em), { used_by: cred.user.uid, used_at: serverTimestamp() });
    }
    batch.set(doc(db, "users", cred.user.uid), {
      name: name.trim().slice(0, 100),
      email: cred.user.email,
      role,
      created_at: serverTimestamp(),
    });
    if (first) batch.set(doc(db, "meta", "setup"), { at: serverTimestamp() });
    await batch.commit();
  } catch (e) {
    await cred.user.delete().catch(() => signOut(auth));
    const msg = e.message === "NOT_INVITED" || e.code === "permission-denied"
      ? "המייל הזה לא הוזמן. רק מי שמנהל הזמין יכול ליצור משתמש."
      : e.message;
    // the login screen re-mounts while the half-created login is removed — keep the message for it
    sessionStorage.setItem("crm-signup-error", msg);
    throw new Error(msg);
  }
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

/** The status list (editable by the team). Falls back to the built-in list until someone saves one. */
export const watchStatuses = (cb, onError) =>
  onSnapshot(doc(db, "meta", "statuses"), (d) => cb(d.exists() && d.data().list?.length ? d.data().list : STATUSES), onError);

const cleanStatus = (s) => ({ name: s.name.trim().slice(0, 50), color: String(s.color || "94a3b8").replace("#", "").slice(0, 6), closed: !!s.closed });
export const saveStatuses = (list) => setDoc(doc(db, "meta", "statuses"), { list: list.filter((s) => s.name?.trim()).map(cleanStatus) });

/** Renames a status in the list and moves every customer that has it. */
export async function renameStatus(list, oldName, newName, customers) {
  const batch = writeBatch(db);
  batch.set(doc(db, "meta", "statuses"), { list: list.map((s) => cleanStatus(s.name === oldName ? { ...s, name: newName } : s)) });
  for (const c of customers.filter((c) => c.status === oldName))
    batch.update(doc(db, "customers", c.id), { status: newName.trim(), updated_at: serverTimestamp() });
  await batch.commit();
}

// ---------- invitations (admin) ----------
export const watchInvites = (cb, onError) =>
  onSnapshot(query(collection(db, "invites"), orderBy("created_at", "desc")), (s) => cb(s.docs.map(fromSnap)), onError);

export async function createInvite(user, email, role) {
  const em = email.trim().toLowerCase();
  if (!/^[^@\s/]+@[^@\s/]+\.[^@\s/]+$/.test(em)) throw new Error("כתובת מייל לא תקינה");
  await setDoc(doc(db, "invites", em), { email: em, role, created_by: user.id, created_at: serverTimestamp(), used_by: null, used_at: null });
}
export const deleteInvite = (email) => deleteDoc(doc(db, "invites", email));

/** The site's address, for sharing with invited people. */
export const siteLink = () => location.origin + location.pathname;

// ---------- custom card fields (defined by an admin) ----------
// meta/fields.list = [{ id, label, type: text|longtext|number|date|phone|email|link|select, options?: [..], multi?: bool }]
// A customer's values live in customers/{id}.extra = { [field id]: string, or a list of strings when multi }
export const FIELD_TYPES = {
  text: "טקסט", longtext: "טקסט ארוך", number: "מספר", date: "תאריך", phone: "טלפון", email: "מייל", link: "קישור", select: "בחירה מרשימה",
};
export const watchFields = (cb, onError) =>
  onSnapshot(doc(db, "meta", "fields"), (d) => cb(d.exists() ? d.data().list ?? [] : []), onError);
export const saveFields = (list) =>
  setDoc(doc(db, "meta", "fields"), {
    list: list
      .filter((f) => f.label?.trim())
      .map((f) => ({
        id: f.id || `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
        label: f.label.trim().slice(0, 60),
        type: FIELD_TYPES[f.type] ? f.type : "text",
        ...(f.multi && f.type !== "longtext" ? { multi: true } : {}),
        ...(f.type === "select" ? { options: (f.options ?? []).map((o) => o.trim().slice(0, 60)).filter(Boolean).slice(0, 40) } : {}),
      })),
  });
/** Clean one custom-field value: a string, or (multi) a list of strings. Empty → null. */
export function cleanExtra(v, def) {
  if (def.multi) {
    const arr = (Array.isArray(v) ? v : v == null || v === "" ? [] : [v]).map((x) => clean(String(x ?? ""), 300)).filter(Boolean).slice(0, 20);
    return arr.length ? arr : null;
  }
  return clean(Array.isArray(v) ? v.join(", ") : v == null ? "" : String(v), def.type === "longtext" ? 2000 : 300);
}
const showExtra = (v) => (v == null ? "—" : Array.isArray(v) ? v.join(", ") : v);

// ---------- extra bubbles ----------
// customers/{id}.more = [{ label, value, name?, role? }]: boxes a user adds to one customer next to contact / phone / email
// (another phone, another contact person…). Each is editable and removable.
/** A bubble is a contact person (name, role, phone in `value`, email) or a free one (title + value). */
export const kindOf = (x) => x.kind ?? (isPhone(x.value) || x.name || x.email ? "contact" : "free");

export function moreOf(c) {
  if (Array.isArray(c?.more)) return c.more;
  // customers saved with the short-lived contacts list: show its extra people / phones as contact bubbles
  const out = [];
  (c?.contacts ?? []).forEach((x, i) => {
    const phones = (x.phones ?? []).slice(i === 0 ? 1 : 0);
    if (i > 0) out.push({ kind: "contact", label: "טלפון", name: x.name ?? "", role: x.role ?? "", value: phones.shift() ?? "", email: x.email ?? "" });
    phones.forEach((p) => out.push({ kind: "contact", label: "טלפון", name: x.name ?? "", role: x.role ?? "", value: p, email: "" }));
  });
  return out;
}
function cleanMore(list = []) {
  return list
    .map((x) => {
      const kind = kindOf(x);
      return kind === "contact"
        ? { kind, label: "טלפון", value: clean(x.value, 30) ?? "", name: clean(x.name, 100) ?? "", role: clean(x.role, 60) ?? "", email: clean(x.email, 200) ?? "" }
        : { kind, label: clean(x.label, 60) || "פרט נוסף", value: clean(x.value, 300) ?? "" };
    })
    .filter((x) => (x.kind === "contact" ? x.value || x.name || x.email : x.value))
    .slice(0, 30);
}

// ---------- writes ----------
function customerFields(form, defs = []) {
  const extra = {};
  for (const f of defs) {
    const v = cleanExtra(form.extra?.[f.id], f);
    if (v != null) extra[f.id] = v;
  }
  return {
    company: clean(form.company, 200) ?? "",
    contact_name: clean(form.contact_name, 100),
    contact_role: clean(form.contact_role, 60),
    phone: clean(form.phone, 30),
    email: clean(form.email, 200),
    more: cleanMore(form.more),
    notes: clean(form.notes, 5000),
    owner: form.owner || null,
    extra,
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

export async function createCustomer(user, form, defs) {
  const fields = customerFields(form, defs);
  if (!fields.company) throw new Error("שם חברה חובה");
  const status = form.status || statusList()[0]?.name || STATUSES[0].name;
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

/** What changed in a customer's details, as readable lines for the history. */
function detailChanges(before, after, defs, ownerName) {
  const lines = [];
  if (after.company !== before.company) lines.push(`שם חברה: ${after.company}`);
  if ((after.owner ?? null) !== (before.owner ?? null)) lines.push(`סוכן: ${ownerName(after.owner)}`);
  for (const [k, label] of [["contact_name", "איש קשר"], ["contact_role", "תפקיד איש הקשר"], ["phone", "טלפון"], ["email", "מייל"]])
    if ((after[k] ?? null) !== (before[k] ?? null)) lines.push(`${label}: ${after[k] ?? "—"}`);
  // extra bubbles: report added / changed ones, and removed ones
  const line = (x) =>
    kindOf(x) === "contact"
      ? `איש קשר: ${[x.name || "ללא שם", x.role && `(${x.role})`, x.value, x.email].filter(Boolean).join(" · ")}`
      : `${x.label}: ${x.value}`;
  // who a bubble is (contact name, or free title) — an edit keeps it, so it reads as "updated"
  const id = (x) => (kindOf(x) === "contact" ? `c:${x.name || x.value}` : `f:${x.label}`);
  const left = moreOf(before).map((x) => ({ id: id(x), text: line(x) }));
  const added = [];
  for (const x of after.more) {
    const i = left.findIndex((w) => w.text === line(x));
    if (i >= 0) left.splice(i, 1);
    else added.push({ id: id(x), text: line(x) });
  }
  for (const a of added) {
    const i = left.findIndex((w) => w.id === a.id);
    if (i >= 0) {
      left.splice(i, 1);
      lines.push(`עודכן – ${a.text}`);
    } else lines.push(`נוסף – ${a.text}`);
  }
  for (const w of left) lines.push(`הוסר – ${w.text}`);
  for (const f of defs) {
    const a = cleanExtra(before.extra?.[f.id], f), b = after.extra[f.id] ?? null;
    if (JSON.stringify(a) !== JSON.stringify(b)) lines.push(`${f.label}: ${showExtra(b)}`);
  }
  if ((after.notes ?? null) !== (before.notes ?? null)) lines.push(after.notes ? "הערות עודכנו" : "הערות נמחקו");
  return lines;
}

/** Save edited customer details; what changed is logged as one update on the board and in the history. */
export async function updateCustomer(user, customer, form, defs, ownerName = (x) => x) {
  const fields = customerFields(form, defs);
  if (!fields.company) throw new Error("שם חברה חובה");
  const lines = detailChanges(customer, fields, defs, ownerName);
  if (!lines.length) return;
  // keep values of fields that were removed from the list (they come back if the field is restored)
  const kept = Object.fromEntries(Object.entries(customer.extra ?? {}).filter(([k]) => !defs.some((f) => f.id === k)));
  const batch = writeBatch(db);
  batch.update(doc(db, "customers", customer.id), { ...fields, extra: { ...kept, ...fields.extra }, updated_at: serverTimestamp() });
  logUpdate(batch, user, customer.id, fields.company, "edit", { text: ["עריכת פרטים:", ...lines.map((l) => `• ${l}`)].join("\n").slice(0, 2000) });
  await batch.commit();
}

const FIELD_LABEL = { owner: "סוכן", contact_name: "איש קשר", phone: "טלפון", email: "מייל" };

/**
 * One update from the card's input area: free text, an optional status change and optional field changes —
 * saved together, and logged as a single entry on the updates board.
 * `fields` holds only the fields the user filled in; `ownerName` turns an owner id into a readable name.
 */
export async function submitUpdate(user, customer, { text, status, fields = {}, ownerName = (x) => x, defs = [] }) {
  const t = clean(text, 1500);
  const statusChanged = status && status !== customer.status;
  const patch = {};
  const lines = [];
  for (const [k, raw] of Object.entries(fields)) {
    if (raw === undefined) continue;
    const def = k.startsWith("x:") ? defs.find((f) => f.id === k.slice(2)) : null;
    if (def) {
      const v = cleanExtra(raw, def);
      if (JSON.stringify(cleanExtra(customer.extra?.[def.id], def)) === JSON.stringify(v)) continue;
      patch[`extra.${def.id}`] = v;
      lines.push(`${def.label}: ${showExtra(v)}`);
      continue;
    }
    const v = k === "owner" ? raw || null : clean(raw, 200);
    if ((customer[k] ?? null) === v) continue;
    patch[k] = v;
    lines.push(`${FIELD_LABEL[k] ?? k}: ${v == null ? "—" : k === "owner" ? ownerName(v) : v}`);
  }
  if (!t && !statusChanged && !lines.length) throw new Error("אין מה לשמור: כתבו עדכון, בחרו סטטוס או מלאו שדה");

  const batch = writeBatch(db);
  batch.update(doc(db, "customers", customer.id), {
    ...patch,
    ...(statusChanged ? { status, status_changed_at: serverTimestamp() } : {}),
    updated_at: serverTimestamp(),
  });
  const body = [t, ...lines.map((l) => `• ${l}`)].filter(Boolean).join("\n").slice(0, 2000) || null;
  logUpdate(batch, user, customer.id, customer.company, statusChanged ? "status" : t ? "note" : "edit", {
    from: statusChanged ? customer.status : null,
    to: statusChanged ? status : null,
    text: body,
  });
  await batch.commit();
}

/** Edit the text of an update (its author or an admin). */
export const editUpdate = (id, text) =>
  updateDoc(doc(db, "updates", id), { text: clean(text, 2000), edited_at: serverTimestamp() });
export const deleteUpdate = (id) => deleteDoc(doc(db, "updates", id));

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
