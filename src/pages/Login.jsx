import { useEffect, useState } from "react";
import { authMessage, isSetUp, login, resetPassword, signUp } from "../db.js";

export default function Login() {
  const [mode, setMode] = useState(() => (sessionStorage.getItem("crm-signup-error") ? "signup" : "login")); // login | signup | reset
  const [firstRun, setFirstRun] = useState(false);
  const [f, setF] = useState({ name: "", email: "", password: "", confirm: "" });
  const [busy, setBusy] = useState(false);
  // a refused sign-up leaves its message here (this screen re-mounts meanwhile); cleared on the next action
  const [error, setError] = useState(() => sessionStorage.getItem("crm-signup-error"));
  const [info, setInfo] = useState(null);

  useEffect(() => {
    isSetUp()
      .then((done) => {
        if (!done) {
          setFirstRun(true);
          setMode("signup");
        }
      })
      .catch(() => {});
  }, []);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const go = (m) => {
    sessionStorage.removeItem("crm-signup-error");
    setMode(m);
    setError(null);
    setInfo(null);
  };

  async function submit(e) {
    e.preventDefault();
    sessionStorage.removeItem("crm-signup-error");
    setError(null);
    setInfo(null);
    if (mode === "signup") {
      if (f.password.length < 8) return setError("סיסמה של 8 תווים לפחות");
      if (f.password !== f.confirm) return setError("הסיסמאות לא זהות");
    }
    setBusy(true);
    try {
      if (mode === "login") await login(f.email, f.password);
      else if (mode === "signup") await signUp(f.name, f.email, f.password);
      else {
        await resetPassword(f.email);
        setInfo("אם המייל רשום, נשלח אליו קישור לאיפוס סיסמה.");
      }
    } catch (err) {
      setError(err.code ? authMessage(err) : err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="center">
      <div className="card auth">
        <h1>Presales CRM</h1>

        {mode !== "reset" && !firstRun && (
          <div className="tabs">
            <button className={mode === "login" ? "active" : ""} onClick={() => go("login")}>התחברות</button>
            <button className={mode === "signup" ? "active" : ""} onClick={() => go("signup")}>יצירת משתמש</button>
          </div>
        )}
        {firstRun && <p className="muted">הגדרה ראשונה: המשתמש הראשון שנרשם הופך למנהל המערכת.</p>}
        {mode === "signup" && !firstRun && <p className="muted small">ההרשמה פתוחה רק למי שהוזמן. הירשמו עם המייל שאליו קיבלתם את ההזמנה.</p>}
        {mode === "reset" && <p className="muted">נשלח לך קישור לאיפוס סיסמה במייל.</p>}

        <form onSubmit={submit}>
          {mode === "signup" && <label>שם מלא<input value={f.name} onChange={set("name")} required autoComplete="name" /></label>}
          <label>מייל<input dir="ltr" type="email" value={f.email} onChange={set("email")} required autoComplete="email" /></label>
          {mode !== "reset" && (
            <label>סיסמה{mode === "signup" && " (8 תווים לפחות)"}
              <input dir="ltr" type="password" value={f.password} onChange={set("password")} required autoComplete={mode === "signup" ? "new-password" : "current-password"} />
            </label>
          )}
          {mode === "signup" && (
            <label>אימות סיסמה<input dir="ltr" type="password" value={f.confirm} onChange={set("confirm")} required autoComplete="new-password" /></label>
          )}
          <button className="btn primary" disabled={busy}>
            {busy ? "רגע…" : mode === "login" ? "כניסה" : mode === "signup" ? "צור משתמש" : "שלח קישור"}
          </button>
        </form>

        {mode === "login" && <button className="link small" onClick={() => go("reset")}>שכחתי סיסמה</button>}
        {mode === "reset" && <button className="link small" onClick={() => go("login")}>חזרה להתחברות</button>}
        {error && <p className="error">{error}</p>}
        {info && <p className="muted">{info}</p>}
      </div>
    </div>
  );
}
