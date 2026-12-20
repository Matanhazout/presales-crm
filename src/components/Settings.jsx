import { useEffect, useState } from "react";
import { FIELD_TYPES, createInvite, deleteInvite, logout, saveFields, renameStatus, saveStatuses, setName, setRole, siteLink, watchInvites } from "../db.js";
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

      {isAdmin && <Invites me={me} team={data.team} />}

      {isAdmin && <FieldManager fields={data.fields} />}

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
        {!isAdmin && <p className="muted small">משתמשים חדשים מצטרפים רק בהזמנה של מנהל.</p>}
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

/** Admin: the list of invited emails. Only these emails can create a user. */
function Invites({ me, team }) {
  const [list, setList] = useState([]);
  const [email, setEmail] = useState("");
  const [role, setRoleSel] = useState("agent");
  const [msg, setMsg] = useState(null);
  const [share, setShare] = useState(null); // email to show share options for
  useEffect(() => watchInvites(setList, (e) => setMsg(e.message)), []);
  const nameOf = (uid) => team.find((u) => u.id === uid)?.name ?? "";

  async function add(e) {
    e.preventDefault();
    setMsg(null);
    try {
      const em = email.trim().toLowerCase();
      if (team.some((u) => u.email?.toLowerCase() === em)) throw new Error("למייל הזה כבר יש משתמש");
      if (list.some((i) => i.email === em)) throw new Error("המייל הזה כבר ברשימת ההזמנות");
      await createInvite(me, em, role);
      setShare(em);
      setEmail("");
    } catch (e2) {
      setMsg(e2.message);
    }
  }

  const open = list.filter((i) => !i.used_by);
  const used = list.filter((i) => i.used_by);

  return (
    <section className="card highlight">
      <h3>הזמנות</h3>
      <p className="muted small">
        אי אפשר להירשם מבחוץ. רק מייל שהוספתם כאן יכול ליצור משתמש, ורק עם המייל הזה. ההרשאה (סוכן או מנהל) נקבעת כאן.
      </p>
      <form className="invite-form" onSubmit={add}>
        <input dir="ltr" type="email" inputMode="email" placeholder="name@company.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <select value={role} onChange={(e) => setRoleSel(e.target.value)}>
          <option value="agent">סוכן</option>
          <option value="admin">מנהל</option>
        </select>
        <button className="btn primary">הזמן</button>
      </form>
      {msg && <p className="error small">{msg}</p>}

      {open.length > 0 && (
        <>
          <h4>הוזמנו, עוד לא הצטרפו ({open.length})</h4>
          {open.map((i) => (
            <div key={i.id}>
              <div className="invite-row">
                <span dir="ltr" className="invite-email">{i.email}</span>
                <span className="muted small">{i.role === "admin" ? "מנהל" : "סוכן"} · {fmtDate(i.created_at)}</span>
                <div className="spacer" />
                <button className="link small" onClick={() => setShare(share === i.email ? null : i.email)}>שלח הזמנה</button>
                <button className="link small danger" onClick={() => confirm(`לבטל את ההזמנה של ${i.email}?`) && deleteInvite(i.id)}>בטל</button>
              </div>
              {share === i.email && <ShareInvite email={i.email} onClose={() => setShare(null)} />}
            </div>
          ))}
        </>
      )}
      {used.length > 0 && (
        <details className="used-invites">
          <summary className="muted small">הצטרפו ({used.length})</summary>
          {used.map((i) => (
            <div key={i.id} className="invite-row muted small">
              <span dir="ltr">{i.email}</span> · {fmtDate(i.used_at)} {nameOf(i.used_by) && `(${nameOf(i.used_by)})`}
            </div>
          ))}
        </details>
      )}
    </section>
  );
}

/** Ready-made invitation message: the site link + "sign up with this email". */
function ShareInvite({ email, onClose }) {
  const link = siteLink();
  const [copied, setCopied] = useState(false);
  const text = `הוזמנת להצטרף ל-Presales CRM.\nכנסו לקישור, לחצו "יצירת משתמש" והירשמו עם המייל ${email}:\n${link}`;
  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className="share-invite">
      <p className="small pre">{text}</p>
      <div className="row wrap">
        <a className="btn small" href={`mailto:${email}?subject=${encodeURIComponent("הזמנה ל-Presales CRM")}&body=${encodeURIComponent(text)}`}>✉️ מייל</a>
        <a className="btn small" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(text)}`}>💬 WhatsApp</a>
        <button className="btn small" onClick={copy}>{copied ? "✓ הועתק" : "📋 העתק"}</button>
        <div className="spacer" />
        <button className="link small" onClick={onClose}>סגור</button>
      </div>
    </div>
  );
}

/** Admin: build the customer card — which extra fields it has, their type and order. */
function FieldManager({ fields }) {
  const [list, setList] = useState(null); // null = not editing
  const [msg, setMsg] = useState(null);
  const rows = list ?? fields;
  const edit = (i, patch) => setList(rows.map((f, j) => (j === i ? { ...f, ...patch } : f)));
  const move = (i, d) => {
    const next = [...rows];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    setList(next);
  };

  async function save() {
    setMsg(null);
    try {
      const labels = rows.map((f) => f.label.trim());
      if (labels.some((l) => !l)) throw new Error("לכל שדה צריך שם");
      if (new Set(labels).size !== labels.length) throw new Error("יש שני שדות עם אותו שם");
      if (rows.some((f) => f.type === "select" && !(f.options ?? []).filter((o) => o.trim()).length)) throw new Error("לשדה בחירה צריך לפחות אפשרות אחת");
      await saveFields(rows);
      setList(null);
      setMsg("נשמר ✓");
    } catch (e) {
      setMsg(e.message);
    }
  }

  return (
    <section className="card">
      <div className="row">
        <h3>שדות בכרטיס לקוח</h3>
        {!list && <button className="btn small" onClick={() => setList(fields.map((f) => ({ ...f })))}>{fields.length ? "עריכה" : "+ הוספת שדות"}</button>}
      </div>
      <p className="muted small">שם החברה, איש קשר, טלפון, מייל, סוכן והערות קיימים תמיד. בועות נוספות ללקוח אחד מוסיפים ב"עריכת פרטים" בכרטיס. כאן מוסיפים עוד שדות משלכם, והם מופיעים בכל כרטיס.</p>
      {!list ? (
        fields.length ? (
          <div className="status-chips">
            {fields.map((f) => <span key={f.id} className="chip field-chip">{f.label} <span className="muted">· {FIELD_TYPES[f.type]}{f.multi ? " · כמה ערכים" : ""}</span></span>)}
          </div>
        ) : (
          <p className="muted small">עוד אין שדות נוספים.</p>
        )
      ) : (
        <div className="status-edit">
          {rows.map((f, i) => (
            <div key={f.id ?? `new${i}`} className="field-row">
              <div className="status-row">
                <input placeholder="שם השדה (למשל: אתר, תעשייה, מספר עובדים)" value={f.label} maxLength={60} onChange={(e) => edit(i, { label: e.target.value })} />
                <select value={f.type} onChange={(e) => edit(i, { type: e.target.value })}>
                  {Object.entries(FIELD_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                {f.type !== "longtext" && (
                  <label className="multi-check" title="אפשר למלא כמה ערכים בשדה הזה">
                    <input type="checkbox" checked={!!f.multi} onChange={(e) => edit(i, { multi: e.target.checked })} /> כמה ערכים
                  </label>
                )}
                <button className="link" disabled={i === 0} onClick={() => move(i, -1)} title="למעלה">▲</button>
                <button className="link" disabled={i === rows.length - 1} onClick={() => move(i, 1)} title="למטה">▼</button>
                <button className="link danger" onClick={() => setList(rows.filter((_, j) => j !== i))} title="הסר">✕</button>
              </div>
              {f.type === "select" && (
                <input className="options-input" placeholder="האפשרויות, מופרדות בפסיק: קטן, בינוני, גדול"
                  value={(f.options ?? []).join(", ")}
                  onChange={(e) => edit(i, { options: e.target.value.split(",") })} />
              )}
            </div>
          ))}
          <button className="link" onClick={() => setList([...rows, { label: "", type: "text" }])}>+ הוסף שדה</button>
          <div className="row">
            <button className="btn primary small" onClick={save}>שמור</button>
            <button className="btn small" onClick={() => setList(null)}>ביטול</button>
          </div>
          <p className="muted small">הסרת שדה מסתירה אותו מהכרטיסים. הערכים שכבר מולאו לא נמחקים.</p>
        </div>
      )}
      {msg && <p className="muted small">{msg}</p>}
    </section>
  );
}
