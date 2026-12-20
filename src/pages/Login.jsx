import { useEffect, useState } from "react";
import { DATA_REPO, SITE_REPO } from "../config.js";
import { checkKey } from "../github.js";
import { MIN_PASSWORD, loadUsers, login, makeUserEntry, saveUsers, storeSession } from "../session.js";

const USERNAME_RE = /^[a-z0-9._-]{2,30}$/;
const KEY_URL = "https://github.com/settings/personal-access-tokens/new";

export default function Login({ onLogin }) {
  const [mode, setMode] = useState(null); // null = checking, "login", "setup"
  const [error, setError] = useState(null);

  useEffect(() => {
    loadUsers()
      .then(({ users }) => setMode(users.length ? "login" : "setup"))
      .catch((e) => {
        setError(e.message);
        setMode("login");
      });
  }, []);

  return (
    <div className="center">
      <div className="card auth">
        <h1>Presales CRM</h1>
        {mode === "login" && <LoginForm onLogin={onLogin} />}
        {mode === "setup" && <SetupForm onLogin={onLogin} />}
        {!mode && <p className="muted">טוען…</p>}
        {error && <p className="error">{error}</p>}
      </div>
    </div>
  );
}

function LoginForm({ onLogin }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const session = await login(username, password);
      storeSession(session, remember);
      onLogin(session);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <label>שם משתמש<input dir="ltr" value={username} onChange={(e) => setUsername(e.target.value)} required autoComplete="username" autoCapitalize="none" /></label>
      <label>סיסמה<input dir="ltr" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" /></label>
      <label className="check"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> זכור אותי במכשיר הזה</label>
      <button className="btn primary" disabled={busy}>{busy ? "נכנס…" : "כניסה"}</button>
      {error && <p className="error">{error}</p>}
    </form>
  );
}

/** First run: the admin connects GitHub once and creates their own user. */
function SetupForm({ onLogin }) {
  const [f, setF] = useState({ githubKey: "", name: "", username: "", password: "", confirm: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError(null);
    const username = f.username.trim().toLowerCase();
    if (!USERNAME_RE.test(username)) return setError("שם משתמש: אותיות באנגלית, ספרות, נקודה, מקף או קו תחתון");
    if (f.password.length < MIN_PASSWORD) return setError(`סיסמה של ${MIN_PASSWORD} תווים לפחות`);
    if (f.password !== f.confirm) return setError("הסיסמאות לא זהות");
    setBusy(true);
    try {
      const githubKey = f.githubKey.trim();
      await checkKey(githubKey);
      const user = { username, name: f.name.trim(), role: "admin" };
      const { sha } = await loadUsers(githubKey);
      await saveUsers([await makeUserEntry(user, f.password, githubKey)], sha, githubKey, `CRM: add admin ${username}`);
      const session = { username, name: user.name, isAdmin: true, githubKey };
      storeSession(session, true);
      onLogin(session);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <p className="muted">הגדרה ראשונה (פעם אחת, רק למנהל)</p>
      <details className="small" open>
        <summary>איך יוצרים מפתח גישה ל-GitHub</summary>
        <ol className="steps">
          <li><a href={KEY_URL} target="_blank" rel="noreferrer">פתחו את הדף הזה</a> (Fine-grained token).</li>
          <li>Expiration: בחרו תאריך רחוק (למשל שנה).</li>
          <li>Repository access ← Only select repositories ← <code dir="ltr">{DATA_REPO.split("/")[1]}</code> וגם <code dir="ltr">{SITE_REPO.split("/")[1]}</code>.</li>
          <li>Permissions ← Repository: <b>Issues</b>: Read and write, <b>Contents</b>: Read and write.</li>
          <li>Generate token, העתיקו והדביקו כאן.</li>
        </ol>
      </details>
      <label>מפתח GitHub<input dir="ltr" type="password" value={f.githubKey} onChange={set("githubKey")} required placeholder="github_pat_…" autoComplete="off" /></label>
      <label>השם שלך<input value={f.name} onChange={set("name")} required /></label>
      <label>שם משתמש<input dir="ltr" value={f.username} onChange={set("username")} required autoCapitalize="none" /></label>
      <label>סיסמה ({MIN_PASSWORD} תווים לפחות)<input dir="ltr" type="password" value={f.password} onChange={set("password")} required autoComplete="new-password" /></label>
      <label>אימות סיסמה<input dir="ltr" type="password" value={f.confirm} onChange={set("confirm")} required autoComplete="new-password" /></label>
      <button className="btn primary" disabled={busy}>{busy ? "שומר…" : "סיום הגדרה"}</button>
      {error && <p className="error">{error}</p>}
    </form>
  );
}
