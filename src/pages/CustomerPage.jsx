import { useCallback, useEffect, useState } from "react";
import { STATUSES } from "../config.js";
import { addNote, changeStatus, createCustomer, getCustomer, isStatusComment, parseComment, updateCustomer } from "../github.js";
import { daysSince, fmtMoney, plain } from "../format.js";
import { Feed } from "./Updates.jsx";

const FIELDS = ["company", "owner", "contact_name", "phone", "email", "value", "next_step", "next_step_date", "notes"];
const toForm = (c) => Object.fromEntries(FIELDS.map((k) => [k, c?.[k] == null ? "" : String(c[k])]));

export default function CustomerPage({ id, data, remember, session }) {
  const isNew = id === "new";
  const [detail, setDetail] = useState(null); // { customer, comments }
  const [form, setForm] = useState({ ...toForm(null), owner: session.username, status: STATUSES[0].name });
  const [dirty, setDirty] = useState(false);
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    if (!isNew) getCustomer(id).then(setDetail).catch((e) => setMsg(e.message));
  }, [id, isNew]);

  // Reload when the app's poll sees changes.
  useEffect(load, [load, data.version]);
  useEffect(() => {
    if (detail && !dirty) setForm(toForm(detail.customer));
  }, [detail, dirty]);

  if (!isNew && !detail) return <p className="muted">{msg ?? "טוען…"}</p>;
  const c = detail?.customer;
  const ro = false;
  const nameOf = (u) => (u ? data.team.find((t) => t.username === u)?.name ?? u : "לא משויך");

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
        const created = await createCustomer(form);
        remember(created);
        location.hash = `/customers/${created.number}`;
      } else {
        remember(await updateCustomer(c, form));
        setDirty(false);
        setMsg("נשמר ✓");
        load();
      }
    });
  };

  const setStatus = (status) =>
    run(async () => {
      remember(await changeStatus(c, status));
      load();
    });

  const submitNote = (e) => {
    e.preventDefault();
    run(async () => {
      await addNote(c.number, note);
      setNote("");
      load();
    });
  };

  const feed = detail
    ? [
        ...detail.comments.map((x) => {
          const { author, text } = parseComment(x);
          return { key: `c${x.id}`, at: x.created_at, who: nameOf(author), kind: isStatusComment(text) ? "status" : "note", text: plain(text) };
        }),
        { key: "created", at: c.created_at, who: nameOf(c.createdBy), kind: "created", text: "לקוח חדש נפתח" },
      ].sort((a, b) => b.at.localeCompare(a.at))
    : [];

  const cur = STATUSES.findIndex((s) => s.name === c?.status);

  return (
    <div className="stack">
      {c && (
        <section className="card">
          <div className="row wrap">
            <h2>{c.company}</h2>
            <span className="muted">
              {nameOf(c.owner)} · {fmtMoney(c.value)} · {daysSince(c.status_changed_at)} ימים בסטטוס
            </span>
            <div className="spacer" />
          </div>
          <div className="path">
            {STATUSES.map((s, i) => {
              const state = i === cur ? "current" : i < cur && !s.closed ? "done" : "";
              return (
                <button key={s.name} className={`step ${state}`} disabled={ro || busy || i === cur} onClick={() => setStatus(s.name)}>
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
            <fieldset disabled={ro || busy} className="form-inner">
              <label>שם חברה *<input value={form.company} onChange={set("company")} required /></label>
              <label>סוכן אחראי
                <select value={form.owner} onChange={set("owner")}>
                  <option value="">לא משויך</option>
                  {data.team.map((u) => <option key={u.username} value={u.username}>{u.name}</option>)}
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
              </div>
            </fieldset>
          </form>
        </section>

        {!isNew && (
          <section className="card">
            <h3>היסטוריה ועדכונים</h3>
            {!ro && (
              <form onSubmit={submitNote} className="stack">
                <textarea rows={2} placeholder="מה קרה? שיחה, פגישה, מייל…" value={note} onChange={(e) => setNote(e.target.value)} required />
                <button className="btn" disabled={busy}>הוסף עדכון</button>
              </form>
            )}
            <Feed items={feed} />
          </section>
        )}
      </div>
    </div>
  );
}
