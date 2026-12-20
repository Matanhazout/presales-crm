import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";

mkdirSync("data", { recursive: true });
export const db = new DatabaseSync("data/crm.sqlite");

db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY,
  username      TEXT NOT NULL UNIQUE COLLATE NOCASE,
  full_name     TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  totp_secret   TEXT,             -- set once the user scanned the QR and confirmed a code
  totp_last_step INTEGER DEFAULT 0, -- blocks reusing the same one-time code
  is_admin      INTEGER NOT NULL DEFAULT 0,
  active        INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token      TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  stage      TEXT NOT NULL,          -- 'password' (waiting for 2FA) | 'enroll' | 'full'
  pending_secret TEXT,               -- TOTP secret shown during enrollment
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS customers (
  id             INTEGER PRIMARY KEY,
  company        TEXT NOT NULL,
  contact_name   TEXT,
  phone          TEXT,
  email          TEXT,
  status         TEXT NOT NULL,
  owner_id       INTEGER REFERENCES users(id) ON DELETE SET NULL,
  value          REAL,
  next_step      TEXT,
  next_step_date TEXT,
  notes          TEXT,
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT NOT NULL DEFAULT (datetime('now')),
  status_changed_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- The updates board: every status change, new customer and note.
CREATE TABLE IF NOT EXISTS updates (
  id          INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  user_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  kind        TEXT NOT NULL,          -- 'created' | 'status' | 'note'
  from_status TEXT,
  to_status   TEXT,
  text        TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS updates_customer ON updates(customer_id, id DESC);
`);

export const STATUSES = [
  "ליד חדש",
  "יצירת קשר",
  "פגישת היכרות",
  "דמו",
  "POC / פיילוט",
  "הצעת מחיר",
  "משא ומתן",
  "נסגר – זכייה",
  "נסגר – הפסד",
];
