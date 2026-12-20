import { useState } from "react";
import { DATA_REPO } from "../config.js";
import { login, setToken } from "../github.js";

const NEW_TOKEN_URL =
  "https://github.com/settings/tokens/new?scopes=repo&description=Presales%20CRM";

export default function Login({ onLogin }) {
  const [token, setTokenInput] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const t = token.trim();
      const session = await login(t);
      setToken(t);
      onLogin(session);
    } catch (err) {
      if (err.status === 401) setError("הטוקן לא תקין או שפג תוקפו.");
      else if (err.message === "NO_REPO_ACCESS")
        setError(
          <>
            אין לחשבון הזה גישה לנתונים. בקשו מהמנהל הזמנה, ואז אשרו אותה{" "}
            <a href={`https://github.com/${DATA_REPO}/invitations`} target="_blank" rel="noreferrer">כאן</a>.
            אם זה טוקן מסוג Fine-grained, צרו במקומו טוקן Classic עם הרשאת repo.
          </>,
        );
      else setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="center">
      <div className="card auth">
        <h1>Presales CRM</h1>
        <p className="muted">
          הכניסה היא עם חשבון GitHub. האימות הדו-שלבי (קוד חד-פעמי) נעשה בחשבון GitHub שלכם.
        </p>
        <ol className="steps">
          <li>
            היכנסו ל-GitHub (עם קוד האימות) ו
            <a href={NEW_TOKEN_URL} target="_blank" rel="noreferrer">צרו טוקן גישה</a>. ההרשאה <code>repo</code> כבר מסומנת. בחרו תוקף, למשל 90 יום.
          </li>
          <li>העתיקו את הטוקן (מתחיל ב-<code>ghp_</code>) והדביקו כאן. בכל מכשיר עושים את זה פעם אחת.</li>
        </ol>
        <form onSubmit={submit}>
          <input
            dir="ltr"
            type="password"
            placeholder="ghp_…"
            value={token}
            onChange={(e) => setTokenInput(e.target.value)}
            required
            autoComplete="off"
          />
          <button className="btn primary" disabled={busy}>{busy ? "בודק…" : "כניסה"}</button>
        </form>
        {error && <p className="error">{error}</p>}
        <p className="muted small">הטוקן נשמר רק בדפדפן הזה ונשלח רק ל-GitHub.</p>
      </div>
    </div>
  );
}
