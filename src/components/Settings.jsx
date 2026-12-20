import { useState } from "react";
import { logout, renameStatus, saveStatuses, setName, setRole } from "../db.js";
import { fmtDate, isClosed } from "../format.js";
import InstallApp from "./InstallApp.jsx";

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
        <InstallApp />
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

      <StatusManager data={data} />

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
                  <td>{data.customers.filter((c) => c.owner === u.id && !isClosed(c.status)).length}</td>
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

/** The team's status list: rename, recolor, reorder, mark as closed, add, remove. */
function StatusManager({ data }) {
  const [list, setList] = useState(null); // null = not editing
  const [msg, setMsg] = useState(null);
  const rows = list ?? data.statuses;
  const edit = (i, patch) => setList(rows.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const move = (i, d) => {
    const next = [...rows];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    setList(next);
  };
  const inUse = (name) => data.customers.filter((c) => c.status === name).length;

  async function save() {
    setMsg(null);
    try {
      const names = rows.map((s) => s.name.trim());
      if (names.some((n) => !n) || new Set(names).size !== names.length) throw new Error("לכל סטטוס צריך שם, בלי כפילויות");
      // renames: same position, different name → move customers too
      let base = data.statuses;
      for (const s of rows) {
        if (s._from && s._from !== s.name.trim()) {
          await renameStatus(base, s._from, s.name.trim(), data.customers);
          base = base.map((b) => (b.name === s._from ? { ...b, name: s.name.trim() } : b));
        }
      }
      await saveStatuses(rows.map(({ _from, ...s }) => s));
      setList(null);
      setMsg("נשמר ✓");
    } catch (e) {
      setMsg(e.message);
    }
  }

  return (
    <section className="card">
      <div className="row"><h3>סטטוסים</h3>{!list && <button className="btn small" onClick={() => setList(data.statuses.map((s) => ({ ...s, _from: s.name })))}>עריכה</button>}</div>
      {!list ? (
        <div className="status-chips">
          {rows.map((s) => (
            <span key={s.name} className="chip" style={{ background: `#${s.color}22`, color: `#${s.color}` }}>
              {s.name}{s.closed && " ✓"}
            </span>
          ))}
        </div>
      ) : (
        <div className="status-edit">
          {rows.map((s, i) => (
            <div key={i} className="status-row">
              <input type="color" value={`#${s.color}`} onChange={(e) => edit(i, { color: e.target.value.slice(1) })} title="צבע" />
              <input value={s.name} maxLength={50} onChange={(e) => edit(i, { name: e.target.value })} />
              <label className="check small" title="סטטוס סגירה: לא נספר כפתוח"><input type="checkbox" checked={!!s.closed} onChange={(e) => edit(i, { closed: e.target.checked })} />סגירה</label>
              <button className="link" disabled={i === 0} onClick={() => move(i, -1)} title="למעלה">▲</button>
              <button className="link" disabled={i === rows.length - 1} onClick={() => move(i, 1)} title="למטה">▼</button>
              <button className="link danger" disabled={!!inUse(s._from ?? s.name) || rows.length < 2}
                title={inUse(s._from ?? s.name) ? `${inUse(s._from ?? s.name)} לקוחות בסטטוס הזה` : "מחק"}
                onClick={() => setList(rows.filter((_, j) => j !== i))}>✕</button>
            </div>
          ))}
          <button className="link" onClick={() => setList([...rows, { name: "", color: "64748b" }])}>+ הוסף סטטוס</button>
          <div className="row">
            <button className="btn primary small" onClick={save}>שמור</button>
            <button className="btn small" onClick={() => setList(null)}>ביטול</button>
          </div>
          <p className="muted small">שינוי שם מעביר אוטומטית את כל הלקוחות שבסטטוס. אי אפשר למחוק סטטוס שיש בו לקוחות.</p>
        </div>
      )}
      {msg && <p className="muted small">{msg}</p>}
    </section>
  );
}
