export async function api(path, { method = "GET", body } = {}) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    credentials: "same-origin",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || "שגיאה");
    err.status = res.status;
    throw err;
  }
  return data;
}

const dt = new Intl.DateTimeFormat("he-IL", { dateStyle: "short", timeStyle: "short" });
const d = new Intl.DateTimeFormat("he-IL", { dateStyle: "short" });
const money = new Intl.NumberFormat("he-IL", { style: "currency", currency: "ILS", maximumFractionDigits: 0 });

// SQLite datetime('now') is UTC without a zone marker.
const parse = (s) => new Date(s.includes("T") ? s : s.replace(" ", "T") + "Z");
export const fmtDateTime = (s) => (s ? dt.format(parse(s)) : "—");
export const fmtDate = (s) => (s ? d.format(new Date(s)) : "—");
export const fmtMoney = (n) => (n == null ? "—" : money.format(n));
export const daysSince = (s) => Math.floor((Date.now() - parse(s).getTime()) / 86_400_000);
export const isOverdue = (s) => !!s && s < new Date().toISOString().slice(0, 10);
export const isClosed = (status) => status.startsWith("נסגר");

export function describeUpdate(u) {
  if (u.kind === "created") return `לקוח חדש נפתח בסטטוס "${u.to_status}"`;
  if (u.kind === "status") return `"${u.from_status}" ← "${u.to_status}"`;
  return u.text;
}
