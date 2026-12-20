import { useState } from "react";
import { checkKey } from "../github.js";
import { MIN_PASSWORD, clearSession, loadUsers, login, makeUserEntry, saveUsers, storeSession } from "../session.js";

const USERNAME_RE = /^[a-z0-9._-]{2,30}$/;

/** Admin: add / remove users, reset passwords, replace the GitHub key. Everyone: change own password. */
export default function Users({ data, refresh, session }) {
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ name: "", username: "", password: "", role: "agent" });

  // Read-modify-write users.json with the latest version from GitHub.
  async function editUsers(change, message) {
    setBusy(true);
    setMsg(null);
    try {
      const { users, sha } = await loadUsers(session.githubKey);
      const next = await change(users);
      await saveUsers(next, sha, session.githubKey, message);
      await refresh();
      return true;
    } catch (e) {
      setMsg(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add(e) {
    e.preventDefault();
    const username = form.username.trim().toLowerCase();
    if (!USERNAME_RE.test(username)) return setMsg("שם משתמש: אותיות באנגלית, ספרות, נקודה, מקף או קו תחתון");
    if (form.password.length < MIN_PASSWORD) return setMsg(`סיסמה של ${MIN_PASSWORD} תווים לפחות`);
    const ok = await editUsers(async (users) => {
      if (users.some((u) => u.username === username)) throw new Error("שם המשתמש תפוס");
      return [...users, await makeUserEntry({ username, name: form.name.trim(), role: form.role }, form.password, session.githubKey)];
    }, `CRM: add user ${username}`);
    if (ok) {
      setMsg(`נוצר. שלחו ל-${form.name} את כתובת האתר, שם המשתמש "${username}" והסיסמה.`);
      setForm({ name: "", username: "", password: "", role: "agent" });
    }
  }

  function resetPassword(u) {
    const password = prompt(`סיסמה חדשה ל-${u.name} (${MIN_PASSWORD} תווים לפחות):`);
    if (!password) return;
    if (password.length < MIN_PASSWORD) return setMsg(`סיסמה של ${MIN_PASSWORD} תווים לפחות`);
    editUsers(
      async (users) => Promise.all(users.map((x) => (x.username === u.username ? makeUserEntry(x, password, session.githubKey) : x))),
      `CRM: reset password ${u.username}`,
    ).then((ok) => ok && setMsg(`הסיסמה של ${u.name} עודכנה.`));
  }

  function remove(u) {
    if (!confirm(`להסיר את ${u.name}? הוא לא יוכל להיכנס יותר.`)) return;
    editUsers(async (users) => users.filter((x) => x.username !== u.username), `CRM: remove user ${u.username}`).then(
      (ok) => ok && setMsg(`${u.name} הוסר. אם יש חשש שהוא שמר את מפתח הגישה, החליפו את המפתח למטה.`),
    );
  }

  function changeRole(u) {
    const role = u.role === "admin" ? "agent" : "admin";
    editUsers(async (users) => users.map((x) => (x.username === u.username ? { ...x, role } : x)), `CRM: ${u.username} → ${role}`);
  }

  return (
    <div className="stack narrow">
      <section className="card">
        <h2>{session.isAdmin ? "משתמשים" : "צוות"}</h2>
        <div className="table-wrap">
          <table>
            <thead><tr><th>שם</th><th>שם משתמש</th><th>תפקיד</th><th>לקוחות פתוחים</th>{session.isAdmin && <th />}</tr></thead>
            <tbody>
              {data.team.map((u) => (
                <tr key={u.username}>
                  <td>{u.name}</td>
                  <td dir="ltr">{u.username}</td>
                  <td>{u.role === "admin" ? "מנהל" : "סוכן"}</td>
                  <td>{data.customers.filter((c) => c.owner === u.username && !c.status.startsWith("נסגר")).length}</td>
                  {session.isAdmin && (
                    <td className="actions">
                      <button className="link" disabled={busy} onClick={() => resetPassword(u)}>איפוס סיסמה</button>
                      {u.username !== session.username && (
                        <>
                          <button className="link" disabled={busy} onClick={() => changeRole(u)}>{u.role === "admin" ? "הפוך לסוכן" : "הפוך למנהל"}</button>
                          <button className="link danger" disabled={busy} onClick={() => remove(u)}>הסר</button>
                        </>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {msg && <p className="muted">{msg}</p>}
      </section>

      {session.isAdmin && (
        <section className="card">
          <h3>משתמש חדש</h3>
          <form onSubmit={add}>
            <fieldset className="form-inner" disabled={busy}>
              <label>שם מלא<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
              <label>שם משתמש (באנגלית)<input dir="ltr" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} required autoCapitalize="none" /></label>
              <label>סיסמה ({MIN_PASSWORD} תווים לפחות)<input dir="ltr" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required autoComplete="off" /></label>
              <label>תפקיד
                <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                  <option value="agent">סוכן</option>
                  <option value="admin">מנהל</option>
                </select>
              </label>
              <div className="full"><button className="btn primary">צור משתמש</button></div>
            </fieldset>
          </form>
        </section>
      )}

      <ChangePassword session={session} editUsers={editUsers} busy={busy} />
      {session.isAdmin && <ReplaceKey session={session} />}
    </div>
  );
}

function ChangePassword({ session, editUsers, busy }) {
  const [f, setF] = useState({ current: "", next: "" });
  const [msg, setMsg] = useState(null);

  async function submit(e) {
    e.preventDefault();
    setMsg(null);
    if (f.next.length < MIN_PASSWORD) return setMsg(`סיסמה של ${MIN_PASSWORD} תווים לפחות`);
    try {
      await login(session.username, f.current); // proves the current password
    } catch {
      return setMsg("הסיסמה הנוכחית שגויה");
    }
    const ok = await editUsers(
      async (users) => Promise.all(users.map((x) => (x.username === session.username ? makeUserEntry(x, f.next, session.githubKey) : x))),
      `CRM: ${session.username} changed password`,
    );
    if (ok) {
      setF({ current: "", next: "" });
      setMsg("הסיסמה עודכנה ✓");
    }
  }

  return (
    <section className="card">
      <h3>שינוי הסיסמה שלי</h3>
      <form onSubmit={submit}>
        <fieldset className="form-inner" disabled={busy}>
          <label>סיסמה נוכחית<input dir="ltr" type="password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} required autoComplete="current-password" /></label>
          <label>סיסמה חדשה<input dir="ltr" type="password" value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} required autoComplete="new-password" /></label>
          <div className="full"><button className="btn">עדכן סיסמה</button></div>
        </fieldset>
      </form>
      {msg && <p className="muted">{msg}</p>}
    </section>
  );
}

/**
 * Replacing the GitHub key (expired, or after removing someone) requires every user's password,
 * which we don't have. So the admin re-creates their own entry with the new key and all other
 * users get a temporary password the admin sets, to hand out again.
 */
function ReplaceKey({ session }) {
  const [f, setF] = useState({ key: "", myPassword: "", tempPassword: "" });
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setMsg(null);
    if (f.tempPassword.length < MIN_PASSWORD) return setMsg(`סיסמה זמנית של ${MIN_PASSWORD} תווים לפחות`);
    if (!confirm("כל המשתמשים האחרים יקבלו את הסיסמה הזמנית. להמשיך?")) return;
    setBusy(true);
    try {
      await login(session.username, f.myPassword);
      const key = f.key.trim();
      await checkKey(key);
      const { users, sha } = await loadUsers(key);
      const next = await Promise.all(
        users.map((u) => makeUserEntry(u, u.username === session.username ? f.myPassword : f.tempPassword, key)),
      );
      await saveUsers(next, sha, key, "CRM: replace GitHub key");
      const s = { ...session, githubKey: key };
      clearSession();
      storeSession(s, true);
      setMsg("המפתח הוחלף. אפשר עכשיו לבטל את המפתח הישן ב-GitHub. כל שאר המשתמשים נכנסים עם הסיסמה הזמנית ומשנים אותה.");
      setTimeout(() => location.reload(), 4000);
    } catch (err) {
      setMsg(err.message === "שם משתמש או סיסמה שגויים" ? "הסיסמה שלך שגויה" : err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <h3>החלפת מפתח GitHub</h3>
      <p className="muted small">
        כשהמפתח פג, או אחרי הסרת עובד שאתם לא בטוחים בו: צרו מפתח חדש (כמו בהגדרה הראשונה), הדביקו כאן, ובטלו את הישן ב-GitHub.
      </p>
      <form onSubmit={submit}>
        <fieldset className="form-inner" disabled={busy}>
          <label className="full">מפתח חדש<input dir="ltr" type="password" value={f.key} onChange={(e) => setF({ ...f, key: e.target.value })} required placeholder="github_pat_…" autoComplete="off" /></label>
          <label>הסיסמה שלך<input dir="ltr" type="password" value={f.myPassword} onChange={(e) => setF({ ...f, myPassword: e.target.value })} required autoComplete="current-password" /></label>
          <label>סיסמה זמנית לכל השאר<input dir="ltr" value={f.tempPassword} onChange={(e) => setF({ ...f, tempPassword: e.target.value })} required autoComplete="off" /></label>
          <div className="full"><button className="btn">החלף מפתח</button></div>
        </fieldset>
      </form>
      {msg && <p className="muted">{msg}</p>}
    </section>
  );
}
