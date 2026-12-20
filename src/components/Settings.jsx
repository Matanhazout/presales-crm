import { useState } from "react";
import { logout, setName, setRole } from "../db.js";
import { fmtDate } from "../format.js";

const ROLE_LABEL = { admin: "מנהל", agent: "סוכן", pending: "ממתין לאישור", disabled: "חסום" };

/** Bottom drawer: my profile, notifications, logout, and (for admins) user management. */
export default function Settings({ data, me }) {
  const isAdmin = me.role === "admin";
  const [msg, setMsg] = useState(null);

  async function act(fn, text) {
    setMsg(null);
    try {
      await fn();
      if (text) setMsg(text);
    } catch (e) {
      setMsg(e.message);
    }
  }

  const pending = data.team.filter((u) => u.role === "pending");
  const others = data.team.filter((u) => u.role !== "pending");

  return (
    <div className="settings-grid">
      <div className="stack">
        <MyName me={me} />
        <Notifications />
        <button className="btn" onClick={logout}>יציאה מהמערכת</button>
      </div>
      <div className="stack">
      {isAdmin && pending.length > 0 && (
        <section className="card highlight">
          <h3>ממתינים לאישור ({pending.length})</h3>
          {pending.map((u) => (
            <div key={u.id} className="row wrap pending-row">
              <strong>{u.name}</strong>
              <span dir="ltr" className="muted">{u.email}</span>
              <span className="muted small">נרשם {fmtDate(u.created_at)}</span>
              <div className="spacer" />
              <button className="btn primary small" onClick={() => act(() => setRole(u.id, "agent"), `${u.name} אושר`)}>אשר כסוכן</button>
              <button className="btn small" onClick={() => act(() => setRole(u.id, "disabled"), `${u.name} נדחה`)}>דחה</button>
            </div>
          ))}
        </section>
      )}

      <section className="card">
        <h3>{isAdmin ? "משתמשים" : "צוות"}</h3>
        <div className="table-wrap">
          <table>
            <thead><tr><th>שם</th><th>מייל</th><th>תפקיד</th><th>לקוחות פתוחים</th>{isAdmin && <th />}</tr></thead>
            <tbody>
              {others.map((u) => (
                <tr key={u.id} className={u.role === "disabled" ? "muted" : ""}>
                  <td>{u.name}{u.id === me.id && " (אני)"}</td>
                  <td dir="ltr">{u.email}</td>
                  <td>{ROLE_LABEL[u.role] ?? u.role}</td>
                  <td>{data.customers.filter((c) => c.owner === u.id && !c.status.startsWith("נסגר")).length}</td>
                  {isAdmin && (
                    <td className="actions">
                      {u.id !== me.id && u.role !== "disabled" && (
                        <>
                          <button className="link" onClick={() => act(() => setRole(u.id, u.role === "admin" ? "agent" : "admin"))}>
                            {u.role === "admin" ? "הפוך לסוכן" : "הפוך למנהל"}
                          </button>
                          <button className="link danger" onClick={() => confirm(`לחסום את ${u.name}?`) && act(() => setRole(u.id, "disabled"), `${u.name} נחסם`)}>חסום</button>
                        </>
                      )}
                      {u.role === "disabled" && (
                        <button className="link" onClick={() => act(() => setRole(u.id, "agent"), `${u.name} הופעל מחדש`)}>הפעל מחדש</button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {msg && <p className="muted">{msg}</p>}
        {!isAdmin && <p className="muted small">משתמשים חדשים נרשמים בעצמם בדף הכניסה, ומנהל מאשר אותם.</p>}
      </section>
      </div>
    </div>
  );
}

function Notifications() {
  const supported = "Notification" in window;
  const [perm, setPerm] = useState(supported ? Notification.permission : "unsupported");
  return (
    <section className="card">
      <h3>התראות</h3>
      {perm === "granted" && <p className="muted small">✓ התראות דפדפן פעילות: תקבלו התראה על עדכונים של אחרים כשהאתר פתוח ברקע.</p>}
      {perm === "default" && (
        <button className="btn small" onClick={async () => setPerm(await Notification.requestPermission())}>הפעל התראות בדפדפן</button>
      )}
      {perm === "denied" && <p className="muted small">ההתראות חסומות בדפדפן. אפשר לאפשר אותן בהגדרות האתר (סמל המנעול בשורת הכתובת).</p>}
      {perm === "unsupported" && <p className="muted small">הדפדפן הזה לא תומך בהתראות.</p>}
    </section>
  );
}

function MyName({ me }) {
  const [name, setNameInput] = useState(me.name);
  const [msg, setMsg] = useState(null);
  return (
    <section className="card">
      <h3>הפרופיל שלי</h3>
      <form
        className="row"
        onSubmit={async (e) => {
          e.preventDefault();
          await setName(me.id, name);
          setMsg("נשמר ✓");
        }}
      >
        <input value={name} onChange={(e) => setNameInput(e.target.value)} required />
        <button className="btn">שמור שם</button>
      </form>
      {msg && <p className="muted small">{msg}</p>}
      <p className="muted small">כדי לשנות סיסמה: צאו מהמערכת ולחצו "שכחתי סיסמה".</p>
    </section>
  );
}
