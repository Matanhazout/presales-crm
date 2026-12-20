import { useEffect, useState } from "react";
import { DATA_REPO } from "../config.js";
import { cancelInvitation, inviteCollaborator, listInvitations, removeCollaborator } from "../github.js";

export default function Users({ data, refresh, session }) {
  const [invites, setInvites] = useState([]);
  const [username, setUsername] = useState("");
  const [msg, setMsg] = useState(null);

  const loadInvites = () => session.isAdmin && listInvitations().then(setInvites).catch(() => {});
  useEffect(() => {
    loadInvites();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function invite(e) {
    e.preventDefault();
    setMsg(null);
    try {
      await inviteCollaborator(username.trim());
      setMsg(`נשלחה הזמנה ל-${username}. הוא צריך לאשר אותה במייל או ב-github.com/${DATA_REPO}/invitations, ואז להיכנס לאתר.`);
      setUsername("");
      loadInvites();
    } catch (err) {
      setMsg(err.status === 404 ? "משתמש GitHub לא נמצא" : err.message);
    }
  }

  async function remove(login) {
    if (!confirm(`להסיר את ${login} מהצוות? הוא יאבד גישה לכל הנתונים.`)) return;
    await removeCollaborator(login);
    refresh();
  }

  async function cancel(inv) {
    await cancelInvitation(inv.id);
    loadInvites();
  }

  return (
    <div className="stack narrow">
      <section className="card">
        <h2>צוות</h2>
        <div className="table-wrap">
          <table>
            <thead><tr><th /><th>משתמש GitHub</th><th>הרשאה</th><th>לקוחות פתוחים</th><th /></tr></thead>
            <tbody>
              {data.team.map((u) => (
                <tr key={u.login}>
                  <td><img src={u.avatar_url} alt="" className="avatar" /></td>
                  <td dir="ltr">{u.login}</td>
                  <td>{u.permissions?.admin ? "מנהל" : u.permissions?.push ? "סוכן" : "צפייה"}</td>
                  <td>{data.customers.filter((c) => c.owner === u.login && !c.status.startsWith("נסגר")).length}</td>
                  <td>
                    {session.isAdmin && u.login !== session.login && (
                      <button className="link danger" onClick={() => remove(u.login)}>הסר</button>
                    )}
                  </td>
                </tr>
              ))}
              {invites.map((inv) => (
                <tr key={inv.id} className="muted">
                  <td />
                  <td dir="ltr">{inv.invitee?.login}</td>
                  <td>הזמנה ממתינה</td>
                  <td />
                  <td><button className="link" onClick={() => cancel(inv)}>בטל</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {session.isAdmin ? (
        <section className="card">
          <h3>הוספת סוכן</h3>
          <p className="muted small">
            לסוכן צריך להיות חשבון GitHub חינמי, עם אימות דו-שלבי מופעל (Settings ← Password and authentication).
          </p>
          <form className="row" onSubmit={invite}>
            <input dir="ltr" placeholder="GitHub username" value={username} onChange={(e) => setUsername(e.target.value)} required />
            <button className="btn primary">שלח הזמנה</button>
          </form>
          {msg && <p className="muted">{msg}</p>}
        </section>
      ) : (
        <p className="muted small">רק מנהל הריפו יכול להוסיף או להסיר סוכנים.</p>
      )}

      <section className="card">
        <h3>התראות לטלפון</h3>
        <ol className="steps">
          <li>מתקינים את אפליקציית <b>GitHub</b> (iOS / Android) ונכנסים איתה לחשבון.</li>
          <li>
            נכנסים ל-<a href={`https://github.com/${DATA_REPO}`} target="_blank" rel="noreferrer">ריפו הנתונים</a> ←{" "}
            <b>Watch</b> ← <b>All Activity</b>.
          </li>
          <li>באפליקציה: Settings ← Notifications ← מפעילים Push.</li>
        </ol>
        <p className="muted small">
          מעכשיו כל לקוח חדש, כל שינוי סטטוס וכל עדכון של סוכן אחר יגיעו כהתראה לטלפון, גם כשהאתר סגור.
        </p>
      </section>
    </div>
  );
}
