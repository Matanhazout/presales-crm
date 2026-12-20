import express from "express";
import os from "node:os";
import path from "node:path";
import QRCode from "qrcode";
import { db, STATUSES } from "./db.js";
import {
  checkPassword, clearFailures, createSession, destroySession, hashPassword, newTotpSecret,
  otpauthUrl, readSession, recordFailure, tooManyAttempts, verifyTotp,
} from "./auth.js";

const PROD = process.argv.includes("--prod");
const PORT = Number(process.env.PORT) || 3000;

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "100kb" }));
app.use((req, res, next) => {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "same-origin",
  });
  next();
});

// ---------- helpers ----------
const fail = (res, status, error) => res.status(status).json({ error });

function requireFull(req, res, next) {
  const s = readSession(req);
  if (!s || s.stage !== "full") return fail(res, 401, "נדרשת התחברות");
  req.user = { id: s.user_id, username: s.username, full_name: s.full_name, is_admin: !!s.is_admin };
  next();
}

function requireAdmin(req, res, next) {
  if (!req.user.is_admin) return fail(res, 403, "מנהל בלבד");
  next();
}

const clean = (v, max = 500) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const publicUser = (u) => ({ id: u.id, username: u.username, full_name: u.full_name, is_admin: !!u.is_admin, active: !!u.active, has_2fa: !!u.totp_secret });

// ---------- live events (Server-Sent Events) ----------
const clients = new Set();
function broadcast(event) {
  const data = `data: ${JSON.stringify(event)}\n\n`;
  for (const res of clients) res.write(data);
}

app.get("/api/events", requireFull, (req, res) => {
  res.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
  res.flushHeaders();
  res.write("retry: 3000\n\n");
  clients.add(res);
  const ping = setInterval(() => res.write(": ping\n\n"), 25_000);
  req.on("close", () => {
    clearInterval(ping);
    clients.delete(res);
  });
});

function addUpdate({ customerId, userId, kind, from = null, to = null, text = null }) {
  const { lastInsertRowid } = db
    .prepare("INSERT INTO updates (customer_id, user_id, kind, from_status, to_status, text) VALUES (?, ?, ?, ?, ?, ?)")
    .run(customerId, userId, kind, from, to, text);
  const update = getUpdates("WHERE up.id = ?", [lastInsertRowid])[0];
  broadcast({ type: "update", update });
  return update;
}

function getUpdates(where = "", params = [], limit = 200) {
  return db
    .prepare(
      `SELECT up.*, c.company, u.full_name AS user_name
       FROM updates up JOIN customers c ON c.id = up.customer_id LEFT JOIN users u ON u.id = up.user_id
       ${where} ORDER BY up.id DESC LIMIT ${Number(limit)}`,
    )
    .all(...params);
}

// ---------- auth ----------
app.get("/api/me", (req, res) => {
  const needsSetup = db.prepare("SELECT COUNT(*) AS n FROM users").get().n === 0;
  const s = readSession(req);
  res.json({
    needsSetup,
    stage: s?.stage ?? null,
    user: s ? { id: s.user_id, username: s.username, full_name: s.full_name, is_admin: !!s.is_admin } : null,
  });
});

// First run only: creates the admin account.
app.post("/api/setup", (req, res) => {
  if (db.prepare("SELECT COUNT(*) AS n FROM users").get().n > 0) return fail(res, 400, "המערכת כבר הוגדרה");
  const username = clean(req.body.username, 50);
  const full_name = clean(req.body.full_name, 100);
  const password = req.body.password;
  if (!username || !full_name || typeof password !== "string" || password.length < 8)
    return fail(res, 400, "שם משתמש, שם מלא וסיסמה של 8 תווים לפחות");
  const { lastInsertRowid } = db
    .prepare("INSERT INTO users (username, full_name, password_hash, is_admin) VALUES (?, ?, ?, 1)")
    .run(username, full_name, hashPassword(password));
  createSession(res, lastInsertRowid, "enroll", newTotpSecret());
  res.json({ stage: "enroll" });
});

app.post("/api/login", (req, res) => {
  const username = clean(req.body.username, 50) ?? "";
  const key = `login:${username.toLowerCase()}:${req.ip}`;
  if (tooManyAttempts(key)) return fail(res, 429, "יותר מדי ניסיונות. נסו שוב בעוד 15 דקות");
  const user = db.prepare("SELECT * FROM users WHERE username = ? AND active = 1").get(username);
  if (!user || typeof req.body.password !== "string" || !checkPassword(req.body.password, user.password_hash)) {
    recordFailure(key);
    return fail(res, 401, "שם משתמש או סיסמה שגויים");
  }
  clearFailures(key);
  const stage = user.totp_secret ? "password" : "enroll";
  createSession(res, user.id, stage, stage === "enroll" ? newTotpSecret() : null);
  res.json({ stage });
});

// QR for first-time Authenticator setup.
app.get("/api/enroll", async (req, res) => {
  const s = readSession(req);
  if (!s || s.stage !== "enroll") return fail(res, 401, "אין הרשמה פעילה");
  const url = otpauthUrl(s.username, s.pending_secret);
  res.json({ qr: await QRCode.toDataURL(url, { margin: 1, width: 240 }), secret: s.pending_secret });
});

// Second step: the 6-digit one-time code.
app.post("/api/verify", (req, res) => {
  const s = readSession(req);
  if (!s || (s.stage !== "password" && s.stage !== "enroll")) return fail(res, 401, "התחילו מחדש");
  const key = `otp:${s.user_id}`;
  if (tooManyAttempts(key)) return fail(res, 429, "יותר מדי ניסיונות. נסו שוב בעוד 15 דקות");

  const code = String(req.body.code ?? "").replace(/\s/g, "");
  const secret = s.stage === "enroll" ? s.pending_secret : s.totp_secret;
  const step = verifyTotp(secret, code, s.totp_last_step);
  if (!step) {
    recordFailure(key);
    return fail(res, 401, "קוד שגוי");
  }
  clearFailures(key);
  db.prepare("UPDATE users SET totp_secret = ?, totp_last_step = ? WHERE id = ?").run(secret, step, s.user_id);
  // Upgrade: drop the half-way session row and issue a fresh full session cookie.
  db.prepare("DELETE FROM sessions WHERE token = ?").run(s.token);
  createSession(res, s.user_id, "full");
  res.json({ ok: true });
});

app.post("/api/logout", (req, res) => {
  destroySession(req, res);
  res.json({ ok: true });
});

// ---------- users ----------
app.get("/api/users", requireFull, (req, res) => {
  res.json(db.prepare("SELECT * FROM users ORDER BY full_name").all().map(publicUser));
});

app.post("/api/users", requireFull, requireAdmin, (req, res) => {
  const username = clean(req.body.username, 50);
  const full_name = clean(req.body.full_name, 100);
  const password = req.body.password;
  if (!username || !full_name || typeof password !== "string" || password.length < 8)
    return fail(res, 400, "שם משתמש, שם מלא וסיסמה ראשונית של 8 תווים לפחות");
  try {
    db.prepare("INSERT INTO users (username, full_name, password_hash, is_admin) VALUES (?, ?, ?, ?)").run(
      username, full_name, hashPassword(password), req.body.is_admin ? 1 : 0,
    );
  } catch {
    return fail(res, 400, "שם המשתמש תפוס");
  }
  res.json({ ok: true });
});

app.patch("/api/users/:id", requireFull, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
  if (!user) return fail(res, 404, "לא נמצא");
  if (id === req.user.id && req.body.active === false) return fail(res, 400, "אי אפשר להשבית את עצמך");
  if (typeof req.body.active === "boolean") {
    db.prepare("UPDATE users SET active = ? WHERE id = ?").run(req.body.active ? 1 : 0, id);
    if (!req.body.active) db.prepare("DELETE FROM sessions WHERE user_id = ?").run(id);
  }
  if (req.body.reset2fa) {
    db.prepare("UPDATE users SET totp_secret = NULL, totp_last_step = 0 WHERE id = ?").run(id);
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(id);
  }
  if (typeof req.body.password === "string") {
    if (req.body.password.length < 8) return fail(res, 400, "סיסמה של 8 תווים לפחות");
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hashPassword(req.body.password), id);
  }
  res.json({ ok: true });
});

// ---------- customers ----------
app.get("/api/statuses", requireFull, (req, res) => res.json(STATUSES));

const CUSTOMER_SELECT = `SELECT c.*, u.full_name AS owner_name FROM customers c LEFT JOIN users u ON u.id = c.owner_id`;

app.get("/api/customers", requireFull, (req, res) => {
  res.json(db.prepare(`${CUSTOMER_SELECT} ORDER BY c.updated_at DESC`).all());
});

app.get("/api/customers/:id", requireFull, (req, res) => {
  const c = db.prepare(`${CUSTOMER_SELECT} WHERE c.id = ?`).get(Number(req.params.id));
  if (!c) return fail(res, 404, "לקוח לא נמצא");
  res.json({ customer: c, updates: getUpdates("WHERE up.customer_id = ?", [c.id]) });
});

function customerFields(body) {
  const value = body.value === "" || body.value == null ? null : Number(body.value);
  return {
    company: clean(body.company, 200),
    contact_name: clean(body.contact_name, 100),
    phone: clean(body.phone, 30),
    email: clean(body.email, 200),
    owner_id: body.owner_id ? Number(body.owner_id) : null,
    value: Number.isFinite(value) ? value : null,
    next_step: clean(body.next_step, 300),
    next_step_date: clean(body.next_step_date, 10),
    notes: clean(body.notes, 5000),
  };
}

app.post("/api/customers", requireFull, (req, res) => {
  const f = customerFields(req.body);
  if (!f.company) return fail(res, 400, "שם חברה חובה");
  const status = STATUSES.includes(req.body.status) ? req.body.status : STATUSES[0];
  const { lastInsertRowid } = db
    .prepare(
      `INSERT INTO customers (company, contact_name, phone, email, status, owner_id, value, next_step, next_step_date, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(f.company, f.contact_name, f.phone, f.email, status, f.owner_id ?? req.user.id, f.value, f.next_step, f.next_step_date, f.notes);
  addUpdate({ customerId: lastInsertRowid, userId: req.user.id, kind: "created", to: status });
  broadcast({ type: "customers" });
  res.json({ id: Number(lastInsertRowid) });
});

app.patch("/api/customers/:id", requireFull, (req, res) => {
  const id = Number(req.params.id);
  const before = db.prepare("SELECT * FROM customers WHERE id = ?").get(id);
  if (!before) return fail(res, 404, "לקוח לא נמצא");

  // Status-only change (from the board) or full edit (from the customer page).
  if (req.body.status !== undefined) {
    if (!STATUSES.includes(req.body.status)) return fail(res, 400, "סטטוס לא חוקי");
    if (req.body.status !== before.status) {
      db.prepare("UPDATE customers SET status = ?, status_changed_at = datetime('now'), updated_at = datetime('now') WHERE id = ?").run(req.body.status, id);
      addUpdate({ customerId: id, userId: req.user.id, kind: "status", from: before.status, to: req.body.status });
    }
  }
  if (req.body.company !== undefined) {
    const f = customerFields(req.body);
    if (!f.company) return fail(res, 400, "שם חברה חובה");
    db.prepare(
      `UPDATE customers SET company = ?, contact_name = ?, phone = ?, email = ?, owner_id = ?, value = ?,
       next_step = ?, next_step_date = ?, notes = ?, updated_at = datetime('now') WHERE id = ?`,
    ).run(f.company, f.contact_name, f.phone, f.email, f.owner_id, f.value, f.next_step, f.next_step_date, f.notes, id);
  }
  broadcast({ type: "customers" });
  res.json({ ok: true });
});

app.post("/api/customers/:id/notes", requireFull, (req, res) => {
  const id = Number(req.params.id);
  const text = clean(req.body.text, 2000);
  if (!text) return fail(res, 400, "טקסט ריק");
  if (!db.prepare("SELECT 1 FROM customers WHERE id = ?").get(id)) return fail(res, 404, "לקוח לא נמצא");
  db.prepare("UPDATE customers SET updated_at = datetime('now') WHERE id = ?").run(id);
  addUpdate({ customerId: id, userId: req.user.id, kind: "note", text });
  res.json({ ok: true });
});

app.delete("/api/customers/:id", requireFull, requireAdmin, (req, res) => {
  db.prepare("DELETE FROM customers WHERE id = ?").run(Number(req.params.id));
  broadcast({ type: "customers" });
  res.json({ ok: true });
});

// ---------- updates board ----------
app.get("/api/updates", requireFull, (req, res) => res.json(getUpdates()));

app.use("/api", (req, res) => fail(res, 404, "לא נמצא"));
app.use((err, req, res, _next) => {
  console.error(err);
  fail(res, 500, "שגיאת שרת");
});

// ---------- front end ----------
if (PROD) {
  const dist = path.resolve("dist");
  app.use(express.static(dist, { index: false }));
  app.get("/{*splat}", (req, res) => res.sendFile(path.join(dist, "index.html")));
} else {
  const { createServer } = await import("vite");
  const vite = await createServer({ server: { middlewareMode: true }, appType: "spa" });
  app.use(vite.middlewares);
}

app.listen(PORT, "0.0.0.0", () => {
  console.log(`\nPresales CRM running (${PROD ? "production" : "dev"}):`);
  console.log(`  http://localhost:${PORT}`);
  for (const nets of Object.values(os.networkInterfaces()))
    for (const n of nets ?? []) if (n.family === "IPv4" && !n.internal) console.log(`  http://${n.address}:${PORT}   (מהטלפון ברשת המשרד)`);
});
