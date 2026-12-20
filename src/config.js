// Firebase project settings (Firebase console → Project settings → Your apps → Web app → Config).
// These values are public by design; access is protected by firestore.rules.
export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyDmxEEqY7irApWYFNWVMCJ51Xv0CE-MZpI",
  authDomain: "crm-pro-4120b.firebaseapp.com",
  projectId: "crm-pro-4120b",
  appId: "1:216625461836:web:e2256838d7f471d05712e9",
};

// Local testing against the Firebase emulators: run `npm run emulators` and open the site with ?emulator
export const USE_EMULATOR =
  typeof location !== "undefined" && location.hostname === "localhost" && new URLSearchParams(location.search).has("emulator");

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
