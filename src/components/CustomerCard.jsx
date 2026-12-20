import { useEffect, useState } from "react";
import { STATUSES } from "../config.js";
import { addNote, changeStatus, createCustomer, deleteCustomer, updateCustomer, watchCustomerUpdates } from "../db.js";
import { daysSince, describeUpdate, fmtDate, fmtDateTime, fmtMoney, isClosed, isOverdue, nameFinder, statusColor } from "../format.js";
import { openCustomer } from "../App.jsx";

const FIELDS = ["company", "owner", "contact_name", "phone", "email", "value", "next_step", "next_step_date", "notes"];
const toForm = (c) => Object.fromEntries(FIELDS.map((k) => [k, c?.[k] == null ? "" : String(c[k])]));

/** Middle column: one customer — status, update history, details. Also the "new customer" form. */
export default function CustomerCard({ id, data, me }) {
  const isNew = id === "new";
  const c = isNew ? null : data.customers.find((x) => x.id === id);
  const [form, setForm] = useState(() => ({ ...toForm(c), owner: c ? c.owner ?? "" : me.id, status: STATUSES[0].name }));
  const [dirty, setDirty] = useState(false);
  const [history, setHistory] = useState([]);
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [showDetails, setShowDetails] = useState(isNew);
  const nameOf = nameFinder(data.team);

  useEffect(() => (isNew ? undefined : watchCustomerUpdates(id, setHistory, (e) => setMsg(e.message))), [id, isNew]);

  // Keep the form in sync with live changes by others, unless I'm in the middle of editing.
  useEffect(() => {
    if (c && !dirty) setForm((f) => ({ ...f, ...toForm(c) }));
  }, [c, dirty]);

  if (!isNew && !c) return <div className="empty"><p className="muted">הלקוח לא נמצא (אולי נמחק).</p></div>;

  const set = (k) => (e) => {
    setDirty(true);
    setForm({ ...form, [k]: e.target.value });
  };

  async function run(fn) {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  }

  const save = (e) => {
    e.preventDefault();
    run(async () => {
      if (isNew) {
        openCustomer(await createCustomer(me, form));
      } else {
        await updateCustomer(c.id, form);
        setDirty(false);
        setMsg("נשמר ✓");
      }
    });
  };

  const submitNote = (e) => {
    e.preventDefault();
    run(async () => {
      await addNote(me, c, note);
      setNote("");
    });
  };

  const remove = () =>
    confirm(`למחוק את ${c.company}? אי אפשר לשחזר.`) &&
    run(async () => {
      await deleteCustomer(c.id);
      openCustomer(null);
    });

  const cur = STATUSES.findIndex((s) => s.name === c?.status);
  const assignable = data.team.filter((u) => u.role === "agent" || u.role === "admin");

  const detailsForm = (
    <form onSubmit={save}>
      <fieldset disabled={busy} className="form-inner">
        <label>שם חברה *<input value={form.company} onChange={set("company")} required autoFocus={isNew} /></label>
        <label>סוכן אחראי
          <select value={form.owner} onChange={set("owner")}>
            <option value="">לא משויך</option>
            {assignable.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </label>
        <label>איש קשר<input value={form.contact_name} onChange={set("contact_name")} /></label>
        <label>טלפון<input dir="ltr" type="tel" value={form.phone} onChange={set("phone")} /></label>
        <label>מייל<input dir="ltr" type="email" value={form.email} onChange={set("email")} /></label>
        <label>שווי משוער (₪)<input dir="ltr" type="number" min="0" value={form.value} onChange={set("value")} /></label>
        {isNew && (
          <label>סטטוס
            <select value={form.status} onChange={set("status")}>
              {STATUSES.map((s) => <option key={s.name}>{s.name}</option>)}
            </select>
          </label>
        )}
        <label>הצעד הבא<input value={form.next_step} onChange={set("next_step")} /></label>
        <label>תאריך לצעד הבא<input type="date" value={form.next_step_date} onChange={set("next_step_date")} /></label>
        <label className="full">הערות<textarea rows={3} value={form.notes} onChange={set("notes")} /></label>
        <div className="full row">
          <button className="btn primary">{busy ? "שומר…" : isNew ? "צור לקוח" : "שמור פרטים"}</button>
          {isNew && <button type="button" className="btn" onClick={() => openCustomer(null)}>ביטול</button>}
          {msg && <span className="muted">{msg}</span>}
          <div className="spacer" />
          {!isNew && me.role === "admin" && <button type="button" className="link danger" onClick={remove}>מחק לקוח</button>}
        </div>
      </fieldset>
    </form>
  );

  if (isNew)
    return (
      <div className="ccard">
        <h2>לקוח חדש</h2>
        {detailsForm}
      </div>
    );

  const late = !isClosed(c.status) && isOverdue(c.next_step_date);

  return (
    <div className="ccard">
      {/* header: name + current status */}
      <div className="ccard-head">
        <div>
          <h2>{c.company}</h2>
          <div className="muted small">
            {c.contact_name && <>{c.contact_name} · </>}
            {c.phone && <a dir="ltr" href={`tel:${c.phone}`}>{c.phone}</a>}
          </div>
        </div>
        <span className="status-big" style={{ background: statusColor(c.status) }}>{c.status}</span>
      </div>

      <div className="facts">
        <div><span className="muted small">סוכן</span><strong>{nameOf(c.owner)}</strong></div>
        <div><span className="muted small">שווי</span><strong>{fmtMoney(c.value)}</strong></div>
        <div><span className="muted small">בסטטוס</span><strong>{daysSince(c.status_changed_at)} ימים</strong></div>
        <div className={late ? "late" : ""}>
          <span className="muted small">צעד הבא</span>
          <strong>{c.next_step || "—"}{c.next_step_date && ` · ${fmtDate(c.next_step_date)}`}</strong>
        </div>
      </div>

      {/* status path: click to move */}
      <div className="path">
        {STATUSES.map((s, i) => {
          const state = i === cur ? "current" : i < cur && !s.closed ? "done" : "";
          return (
            <button key={s.name} className={`step ${state}`} disabled={busy || i === cur} onClick={() => run(() => changeStatus(me, c, s.name))}>
              {state === "done" && "✓ "}{s.name}
            </button>
          );
        })}
      </div>

      {/* history */}
      <section className="history">
        <h3>היסטוריית עדכונים</h3>
        <form onSubmit={submitNote} className="note-form">
          <textarea rows={2} placeholder="הוסיפו עדכון: שיחה, פגישה, מייל…" value={note} onChange={(e) => setNote(e.target.value)} required />
          <button className="btn primary" disabled={busy}>הוסף</button>
        </form>
        <ol className="timeline">
          {history.map((u) => (
            <li key={u.id} className={`k-${u.kind}`}>
              <div className="tl-meta"><strong>{u.by_name}</strong> <span className="muted small">{fmtDateTime(u.at)}</span></div>
              <div className="pre">{describeUpdate(u)}</div>
            </li>
          ))}
          {!history.length && <li className="muted small">אין עדכונים עדיין</li>}
        </ol>
      </section>

      {/* details, folded by default */}
      <section className="details">
        <button className="fold" onClick={() => setShowDetails((s) => !s)}>
          {showDetails ? "▾" : "◂"} פרטי לקוח {dirty && <span className="muted small">(לא נשמר)</span>}
        </button>
        {showDetails && detailsForm}
        {!showDetails && msg && <p className="muted small">{msg}</p>}
      </section>
    </div>
  );
}
