"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function sendCode(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      // Only agents invited by an admin can sign in.
      options: { shouldCreateUser: false },
    });
    setBusy(false);
    if (error) {
      setError("לא ניתן לשלוח קוד. ודא שהמייל הוזמן למערכת ונסה שוב בעוד דקה.");
      return;
    }
    setStep("code");
  }

  async function verifyCode(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token: code.trim(),
      type: "email",
    });
    setBusy(false);
    if (error) {
      setError("קוד שגוי או שפג תוקפו.");
      return;
    }
    router.replace("/");
    router.refresh();
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="mb-1 text-2xl font-bold">Presales CRM</h1>
        <p className="mb-6 text-sm text-slate-500">כניסה מאובטחת עם קוד חד-פעמי במייל</p>

        {step === "email" ? (
          <form onSubmit={sendCode} className="space-y-4">
            <label className="block">
              <span className="text-sm font-medium">מייל</span>
              <input
                type="email"
                required
                dir="ltr"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input mt-1"
              />
            </label>
            <button disabled={busy} className="btn-primary w-full">
              {busy ? "שולח…" : "שלח קוד"}
            </button>
          </form>
        ) : (
          <form onSubmit={verifyCode} className="space-y-4">
            <p className="text-sm text-slate-600">
              שלחנו קוד ל-<span dir="ltr">{email}</span>
            </p>
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6,10}"
              required
              dir="ltr"
              placeholder="123456"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="input text-center text-2xl tracking-widest"
            />
            <button disabled={busy} className="btn-primary w-full">
              {busy ? "מאמת…" : "כניסה"}
            </button>
            <button type="button" onClick={() => setStep("email")} className="w-full text-sm text-slate-500">
              החלף מייל
            </button>
          </form>
        )}

        {error && <p className="mt-4 text-sm text-red-600">{error}</p>}
      </div>
    </main>
  );
}
