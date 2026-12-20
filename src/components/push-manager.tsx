"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { removePushSubscription, savePushSubscription, sendTestPush } from "@/lib/actions";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (ch) => ch.charCodeAt(0));
}

export function PushManager() {
  // null during server render; true/false in the browser.
  const supported = useSyncExternalStore(
    () => () => {},
    () => "serviceWorker" in navigator && "PushManager" in window,
    () => null,
  );
  const [sub, setSub] = useState<PushSubscription | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!supported) return;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then((reg) => reg.pushManager.getSubscription())
      .then(setSub);
  }, [supported]);

  async function enable() {
    setBusy(true);
    setMsg(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setMsg("ההרשאה להתראות נדחתה. אפשר לשנות בהגדרות הדפדפן.");
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const s = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!),
      });
      await savePushSubscription(JSON.parse(JSON.stringify(s)));
      setSub(s);
      setMsg("התראות הופעלו במכשיר הזה.");
    } catch {
      setMsg("לא הצלחנו להפעיל התראות.");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    if (!sub) return;
    setBusy(true);
    await removePushSubscription(sub.endpoint);
    await sub.unsubscribe();
    setSub(null);
    setBusy(false);
  }

  if (supported === null) return null;
  if (!supported) {
    return (
      <p className="text-sm text-slate-600">
        הדפדפן הזה לא תומך בהתראות. באייפון: פתחו ב-Safari ← שיתוף ← &quot;הוסף למסך הבית&quot;, ואז פתחו את האפליקציה
        מהמסך הראשי והיכנסו שוב לעמוד הזה.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-600">
        {sub ? "✓ המכשיר הזה מקבל התראות על שינויי סטטוס של כל הצוות." : "המכשיר הזה לא מקבל התראות."}
      </p>
      <div className="flex gap-2">
        {sub ? (
          <>
            <button onClick={() => sendTestPush()} disabled={busy} className="btn-secondary">
              שלח התראת בדיקה
            </button>
            <button onClick={disable} disabled={busy} className="btn-secondary">
              כבה התראות
            </button>
          </>
        ) : (
          <button onClick={enable} disabled={busy} className="btn-primary">
            הפעל התראות בטלפון / מחשב
          </button>
        )}
      </div>
      {msg && <p className="text-sm text-slate-500">{msg}</p>}
    </div>
  );
}
