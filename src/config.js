// The private repository that stores the CRM data (customers = issues).
// Set at build time with VITE_DATA_REPO, e.g. "Matanhazout/presales-crm-data".
export const DATA_REPO = import.meta.env?.VITE_DATA_REPO || "Matanhazout/presales-crm-data";
// The repository of this site; users.json (encrypted logins) lives here.
export const SITE_REPO = import.meta.env?.VITE_SITE_REPO || "Matanhazout/presales-crm";

export const STATUSES = [
  { name: "ליד חדש", color: "94a3b8" },
  { name: "יצירת קשר", color: "38bdf8" },
  { name: "פגישת היכרות", color: "818cf8" },
  { name: "דמו", color: "a78bfa" },
  { name: "POC / פיילוט", color: "e879f9" },
  { name: "הצעת מחיר", color: "fbbf24" },
  { name: "משא ומתן", color: "fb923c" },
  { name: "נסגר – זכייה", color: "22c55e", closed: true },
  { name: "נסגר – הפסד", color: "ef4444", closed: true },
];

export const CUSTOMER_LABEL = "לקוח";
export const STATUS_PREFIX = "סטטוס: ";
export const POLL_MS = 30_000;
