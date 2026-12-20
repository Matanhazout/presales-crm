import { useEffect, useState } from "react";
import { api } from "../api.js";

/** Handles: first-run setup → password → Authenticator enrollment (QR) or one-time code. */
export default function Login({ auth, onDone }) {
  const [step, setStep] = useState(auth.needsSetup ? "setup" : auth.stage ?? "login");
  const [form, setForm] = useState({ username: "", full_name: "", password: "", code: "" });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [enroll, setEnroll] = useState(null);

  useEffect(() => {
    if (step === "enroll") api("/enroll").then(setEnroll).catch(() => setStep("login"));
  }, [step]);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e, path, body, next) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api(path, { method: "POST", body });
      if (next) next(r);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="center">
      <div className="card auth">
        <h1>Presales CRM</h1>

        {step === "setup" && (
          <form onSubmit={(e) => submit(e, "/setup", form, (r) => setStep(r.stage))}>
            <p className="muted">הגדרה ראשונה: יצירת משתמש מנהל</p>
            <label>שם מלא<input value={form.full_name} onChange={set("full_name")} required /></label>
            <label>שם משתמש<input dir="ltr" value={form.username} onChange={set("username")} required autoComplete="username" /></label>
            <label>סיסמה (8 תווים לפחות)<input dir="ltr" type="password" minLength={8} value={form.password} onChange={set("password")} required autoComplete="new-password" /></label>
            <button className="btn primary" disabled={busy}>המשך</button>
          </form>
        )}

        {step === "login" && (
          <form onSubmit={(e) => submit(e, "/login", { username: form.username, password: form.password }, (r) => setStep(r.stage))}>
            <p className="muted">שלב 1 מתוך 2: שם משתמש וסיסמה</p>
            <label>שם משתמש<input dir="ltr" value={form.username} onChange={set("username")} required autoComplete="username" /></label>
            <label>סיסמה<input dir="ltr" type="password" value={form.password} onChange={set("password")} required autoComplete="current-password" /></label>
            <button className="btn primary" disabled={busy}>המשך</button>
          </form>
        )}

        {step === "enroll" && (
          <form onSubmit={(e) => submit(e, "/verify", { code: form.code }, onDone)}>
            <p className="muted">הגדרת אימות דו-שלבי (פעם אחת)</p>
            <ol className="steps">
              <li>התקינו בטלפון Google Authenticator או Microsoft Authenticator</li>
              <li>לחצו "+" וסרקו את הקוד</li>
              <li>הקלידו את 6 הספרות שמופיעות באפליקציה</li>
            </ol>
            {enroll && (
              <>
                <img src={enroll.qr} alt="QR" className="qr" />
                <details className="muted small">
                  <summary>לא מצליחים לסרוק?</summary>
                  הקלידו ידנית: <code dir="ltr">{enroll.secret}</code>
                </details>
              </>
            )}
            <CodeInput value={form.code} onChange={set("code")} />
            <button className="btn primary" disabled={busy}>אישור</button>
          </form>
        )}

        {step === "password" && (
          <form onSubmit={(e) => submit(e, "/verify", { code: form.code }, onDone)}>
            <p className="muted">שלב 2 מתוך 2: הקוד החד-פעמי מאפליקציית ה-Authenticator</p>
            <CodeInput value={form.code} onChange={set("code")} />
            <button className="btn primary" disabled={busy}>כניסה</button>
            <button type="button" className="link" onClick={() => setStep("login")}>חזרה</button>
          </form>
        )}

        {error && <p className="error">{error}</p>}
      </div>
    </div>
  );
}

function CodeInput({ value, onChange }) {
  return (
    <input
      className="code"
      dir="ltr"
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="\d{6}"
      maxLength={6}
      placeholder="000000"
      value={value}
      onChange={onChange}
      required
      autoFocus
    />
  );
}
