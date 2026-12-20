import { STATUSES } from "./config.js";

const dt = new Intl.DateTimeFormat("he-IL", { dateStyle: "short", timeStyle: "short" });
const d = new Intl.DateTimeFormat("he-IL", { dateStyle: "short" });
const money = new Intl.NumberFormat("he-IL", { style: "currency", currency: "ILS", maximumFractionDigits: 0 });

export const fmtDateTime = (s) => (s ? dt.format(new Date(s)) : "—");
export const fmtDate = (s) => (s ? d.format(new Date(s)) : "—");
export const fmtMoney = (n) => (n == null || Number.isNaN(n) ? "—" : money.format(n));
export const daysSince = (s) => Math.max(0, Math.floor((Date.now() - new Date(s).getTime()) / 86_400_000));
export const isOverdue = (s) => !!s && s < new Date().toISOString().slice(0, 10);
// The live status list (from the database); App updates it whenever the team edits the list.
let current = STATUSES;
export const setStatusList = (list) => (current = list);
export const statusList = () => current;
export const isClosed = (status) => !!current.find((x) => x.name === status)?.closed;
export const statusColor = (status) => `#${current.find((x) => x.name === status)?.color ?? "94a3b8"}`;

/** Colors for new statuses and for customer names (readable on white). */
export const PALETTE = ["2563eb", "db2777", "059669", "d97706", "7c3aed", "dc2626", "0891b2", "65a30d", "c026d3", "ea580c", "4f46e5", "0d9488"];
/** A stable, distinct color per customer, so the same customer looks the same everywhere. */
export function customerColor(id = "") {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `#${PALETTE[h % PALETTE.length]}`;
}

/** Comment text for the feed: strips the markdown bold we use in status comments. */
export const plain = (s = "") => s.replace(/\*\*/g, "");

export function describeUpdate(u) {
  if (u.kind === "created") return `לקוח חדש נפתח בסטטוס "${u.to}"`;
  if (u.kind === "status") return `סטטוס: ${u.from} ← ${u.to}${u.text ? `\n${u.text}` : ""}`;
  return u.text ?? "";
}

export const nameFinder = (team) => (id) => (id ? team.find((t) => t.id === id)?.name ?? "—" : "לא משויך");

/** Looks like a phone number (digits, spaces, dashes, brackets, optional +). */
export const isPhone = (v) => /^[+\d][\d\s\-()]{6,}$/.test(v ?? "");
