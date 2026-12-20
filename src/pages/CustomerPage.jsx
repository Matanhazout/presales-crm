import { useEffect, useState } from "react";
import { STATUSES } from "../config.js";
import { addNote, changeStatus, createCustomer, deleteCustomer, updateCustomer, watchCustomerUpdates } from "../db.js";
import { daysSince, fmtMoney, nameFinder } from "../format.js";
import { Feed } from "./Updates.jsx";

const FIELDS = ["company", "owner", "contact_name", "phone", "email", "value", "next_step", "next_step_date", "notes"];
const toForm = (c) => Object.fromEntries(FIELDS.map((k) => [k, c?.[k] == null ? "" : String(c[k])]));

export default function CustomerPage({ id, data, me }) {
  const isNew = id === "new";
  const c = isNew ? null : data.customers.find((x) => x.id === id);
  const [form, setForm] = useState(() => ({ ...toForm(c), owner: c ? c.owner ?? "" : me.id, status: STATUSES[0].name }));
  const [dirty, setDirty] = useState(false);
  const [history, setHistory] = useState([]);
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const nameOf = nameFinder(data.team);

  useEffect(() => (isNew ? undefined : watchCustomerUpdates(id, setHistory, (e) => setMsg(e.message))), [id, isNew]);

  // Keep the form in sync with live changes by others, unless I'm in the middle of editing.
  useEffect(() => {
    if (c && !dirty) setForm((f) => ({ ...f, ...toForm(c) }));
  }, [c, dirty]);

  if (!isNew && !c) return <p className="muted">הלקוח לא נמצא (אולי נמחק).</p>;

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
        const newId = await createCustomer(me, form);
        location.hash = `/customers/${newId}`;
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
      location.hash = "/customers";
    });

  const cur = STATUSES.findIndex((s) => s.name === c?.status);
  const assignable = data.team.filter((u) => u.role === "agent" || u.role === "admin");

  return (
    <div className="stack">
      {c && (
        <section className="card">
          <div className="row wrap">
            <h2>{c.company}</h2>
            <span className="muted">
              {nameOf(c.owner)} · {fmtMoney(c.value)} · {daysSince(c.status_changed_at)} ימים בסטטוס
            </span>
          </div>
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
        </section>
      )}

      <div className="grid">
        <section className="card">
          <h3>{isNew ? "לקוח חדש" : "פרטים"}</h3>
          <form onSubmit={save}>
            <fieldset disabled={busy} className="form-inner">
              <label>שם חברה *<input value={form.company} onChange={set("company")} required /></label>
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
                <button className="btn primary">{busy ? "שומר…" : isNew ? "צור לקוח" : "שמור"}</button>
                {msg && <span className="muted">{msg}</span>}
                <div className="spacer" />
                {!isNew && me.role === "admin" && <button type="button" className="link danger" onClick={remove}>מחק לקוח</button>}
              </div>
            </fieldset>
          </form>
        </section>

        {!isNew && (
          <section className="card">
            <h3>היסטוריה ועדכונים</h3>
            <form onSubmit={submitNote} className="stack">
              <textarea rows={2} placeholder="מה קרה? שיחה, פגישה, מייל…" value={note} onChange={(e) => setNote(e.target.value)} required />
              <button className="btn" disabled={busy}>הוסף עדכון</button>
            </form>
            <Feed updates={history} />
          </section>
        )}
      </div>
    </div>
  );
}
