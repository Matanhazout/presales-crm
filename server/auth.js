import crypto from "node:crypto";
import { db } from "./db.js";

// ---------- Passwords (scrypt, built into Node) ----------
export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return `${salt.toString("hex")}:${hash.toString("hex")}`;
}

export function checkPassword(password, stored) {
  const [salt, hash] = stored.split(":");
  const test = crypto.scryptSync(password, Buffer.from(salt, "hex"), 64);
  return crypto.timingSafeEqual(test, Buffer.from(hash, "hex"));
}

// ---------- TOTP (RFC 6238), works with Google / Microsoft Authenticator ----------
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function newTotpSecret() {
  const bytes = crypto.randomBytes(20);
  let bits = "";
  for (const b of bytes) bits += b.toString(2).padStart(8, "0");
  let out = "";
  for (let i = 0; i + 5 <= bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5), 2)];
  return out;
}

function base32Decode(s) {
  let bits = "";
  for (const ch of s.replace(/=+$/, "").toUpperCase()) bits += B32.indexOf(ch).toString(2).padStart(5, "0");
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

function totpAt(secret, step) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const h = crypto.createHmac("sha1", base32Decode(secret)).update(msg).digest();
  const o = h[h.length - 1] & 0xf;
  const code = (h.readUInt32BE(o) & 0x7fffffff) % 1_000_000;
  return code.toString().padStart(6, "0");
}

/** Returns the matched time step (±1 window for clock drift) or null. */
export function verifyTotp(secret, code, lastStep = 0) {
  if (!/^\d{6}$/.test(code)) return null;
  const now = Math.floor(Date.now() / 30_000);
  for (const step of [now - 1, now, now + 1]) {
    if (step <= lastStep) continue; // one-time: a used code cannot be replayed
    const a = Buffer.from(totpAt(secret, step));
    if (crypto.timingSafeEqual(a, Buffer.from(code))) return step;
  }
  return null;
}

export function otpauthUrl(username, secret) {
  const label = encodeURIComponent(`Presales CRM:${username}`);
  return `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent("Presales CRM")}&digits=6&period=30`;
}

// ---------- Sessions (httpOnly cookie) ----------
const COOKIE = "crm_session";
const HALF_STEP_MS = 10 * 60 * 1000; // 10 minutes to finish the 2FA step
const FULL_MS = 12 * 60 * 60 * 1000; // 12 hours logged in

export function createSession(res, userId, stage, pendingSecret = null) {
  const token = crypto.randomBytes(32).toString("hex");
  const ttl = stage === "full" ? FULL_MS : HALF_STEP_MS;
  db.prepare("INSERT INTO sessions (token, user_id, stage, pending_secret, expires_at) VALUES (?, ?, ?, ?, ?)").run(
    token, userId, stage, pendingSecret, Date.now() + ttl,
  );
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.HTTPS === "1",
    maxAge: ttl,
    path: "/",
  });
  return token;
}

export function readSession(req) {
  const token = parseCookies(req.headers.cookie)[COOKIE];
  if (!token) return null;
  const s = db
    .prepare(
      `SELECT s.*, u.username, u.full_name, u.is_admin, u.active, u.totp_secret, u.totp_last_step
       FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?`,
    )
    .get(token);
  if (!s || s.expires_at < Date.now() || !s.active) {
    if (s) db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
    return null;
  }
  return s;
}

export function destroySession(req, res) {
  const token = parseCookies(req.headers.cookie)[COOKIE];
  if (token) db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
  res.clearCookie(COOKIE, { path: "/" });
}

function parseCookies(header = "") {
  return Object.fromEntries(
    header
      .split(";")
      .map((c) => c.trim().split("="))
      .filter(([k, v]) => k && v)
      .map(([k, v]) => [k, decodeURIComponent(v)]),
  );
}

// ---------- Brute-force protection ----------
const attempts = new Map(); // key -> { count, until }
export function tooManyAttempts(key) {
  const a = attempts.get(key);
  return a && a.until > Date.now() && a.count >= 5;
}
export function recordFailure(key) {
  const a = attempts.get(key);
  if (!a || a.until < Date.now()) attempts.set(key, { count: 1, until: Date.now() + 15 * 60 * 1000 });
  else a.count++;
}
export function clearFailures(key) {
  attempts.delete(key);
}
