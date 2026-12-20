const dateFmt = new Intl.DateTimeFormat("he-IL", { dateStyle: "short" });
const dateTimeFmt = new Intl.DateTimeFormat("he-IL", { dateStyle: "short", timeStyle: "short" });
const moneyFmt = new Intl.NumberFormat("he-IL", { style: "currency", currency: "ILS", maximumFractionDigits: 0 });

export const fmtDate = (d: string | null) => (d ? dateFmt.format(new Date(d)) : "—");
export const fmtDateTime = (d: string) => dateTimeFmt.format(new Date(d));
export const fmtMoney = (n: number | null) => (n == null ? "—" : moneyFmt.format(n));

export function daysSince(d: string) {
  return Math.floor((Date.now() - new Date(d).getTime()) / 86_400_000);
}

/** Days without movement before a deal is flagged as stuck. */
export const STALE_DAYS = 14;

export function isOverdue(date: string | null) {
  if (!date) return false;
  const today = new Date().toISOString().slice(0, 10);
  return date < today;
}
