import { useEffect, useState } from "react";
import { createCustomer, moreOf, deleteCustomer, deleteUpdate, editUpdate, submitUpdate, updateCustomer, watchCustomerUpdates } from "../db.js";
import { customerColor, describeUpdate, fmtDate, fmtDateTime, nameFinder, statusColor } from "../format.js";
import { openCustomer } from "../App.jsx";
import StatusSelect from "./StatusSelect.jsx";
import { AnyFieldInput, CallList, MoreEditor, fieldDisplay, isPhone, smartValue } from "./CustomField.jsx";

const FIELDS = ["company", "owner", "contact_name", "contact_role", "phone", "email", "notes"];
const toForm = (c) => ({
  ...Object.fromEntries(FIELDS.map((k) => [k, c?.[k] == null ? "" : String(c[k])])),
  more: moreOf(c).map((x) => ({ ...x })),
  extra: { ...(c?.extra ?? {}) },
});

/**
 * Middle column, one customer, top to bottom:
 *   1. customer details (with "edit details")
 *   2. input area: write an update / change status / fill other fields — saved as one update
 *   3. update history (own updates can be edited or deleted)
 * With id "new" it is the new-customer form.
 */
export default function CustomerCard({ id, data, me }) {
  const isNew = id === "new";
  const c = isNew ? null : data.customers.find((x) => x.id === id);
  const [history, setHistory] = useState([]);
  const [editing, setEditing] = useState(isNew);
  const [err, setErr] = useState(null);
  const nameOf = nameFinder(data.team);

  useEffect(() => (isNew ? undefined : watchCustomerUpdates(id, setHistory, (e) => setErr(e.message))), [id, isNew]);

  if (isNew)
    return (
      <div className="ccard">
        <div className="card-back"><button className="link" onClick={() => openCustomer(null)}>→ חזרה</button></div>
        <h2>לקוח חדש</h2>
        <DetailsForm data={data} me={me} onDone={(newId) => openCustomer(newId)} onCancel={() => openCustomer(null)} />
      </div>
    );
  if (!c) return <div className="empty"><p className="muted">הלקוח לא נמצא (אולי נמחק).</p></div>;

  const color = customerColor(c.id);
  // everyone we talk to, in one bubble: the main contact, then every bubble that holds a phone number
  const more = moreOf(c);
  const people = [
    ...(c.contact_name || c.phone ? [{ name: c.contact_name, role: c.contact_role, phone: c.phone }] : []),
    ...more.filter((x) => isPhone(x.value)).map((x) => ({ name: x.name, role: x.role, phone: x.value })),
  ];

  return (
    <div className="ccard">
      <div className="card-back"><button className="link" onClick={() => openCustomer(null)}>→ חזרה ללקוחות</button></div>

      {/* 1. customer details */}
      <section className="block details-block" style={{ borderTopColor: color }}>
        <div className="ccard-head">
          <div className="title">
            <span className="avatar-c" style={{ background: color }}>{c.company.trim()[0]}</span>
            <h2 style={{ color }}>{c.company}</h2>
          </div>
        </div>

        <div className="status-hero" style={{ "--sc": statusColor(c.status) }}>
          <span className="status-hero-label">סטטוס נוכחי</span>
          <strong>{c.status}</strong>
          <span className="status-hero-since">מאז {fmtDate(c.status_changed_at)}</span>
        </div>

        {editing ? (
          <DetailsForm data={data} me={me} customer={c} onDone={() => setEditing(false)} onCancel={() => setEditing(false)} />
        ) : (
          <>
            <dl className="facts">
              <CallList people={people} />
              <Fact label="מייל" value={c.email && <a dir="ltr" href={`mailto:${c.email}`}>{c.email}</a>} />
              {more.filter((x) => !isPhone(x.value)).map((x, i) => (
                <Fact key={i} label={x.label} value={<>{smartValue(x.value)}{(x.name || x.role) && <span className="who">{[x.name, x.role].filter(Boolean).join(" · ")}</span>}</>} />
              ))}
              <Fact label="סוכן אחראי" value={nameOf(c.owner)} />
              {data.fields.map((f) => (
                <Fact key={f.id} label={f.label} value={fieldDisplay(f, c.extra?.[f.id])} wide={f.type === "longtext"} />
              ))}
              {c.notes && <Fact label="הערות" value={<span className="pre">{c.notes}</span>} wide />}
            </dl>
            <div className="row">
              <button className="btn small" onClick={() => setEditing(true)}>✎ עריכת פרטים</button>
            </div>
          </>
        )}
      </section>

      {/* 2. input area */}
      <Composer key={c.id} c={c} data={data} me={me} />

      {/* 3. history */}
      <section className="block">
        <h3>היסטוריית עדכונים <span className="muted small">({history.length})</span></h3>
        {err && <p className="error small">{err}</p>}
        <ol className="timeline">
          {history.map((u) => <HistoryItem key={u.id} u={u} me={me} />)}
          {!history.length && <li className="muted small">אין עדכונים עדיין</li>}
        </ol>
      </section>
    </div>
  );
}

function Fact({ label, value, wide }) {
  return (
    <div className={`fact ${wide ? "wide" : ""}`}>
      <dt>{label}</dt>
      <dd>{value || <span className="muted">—</span>}</dd>
    </div>
  );
}

/** Input area: text + status + optional fields, saved as one update. */
function Composer({ c, data, me }) {
  const [text, setText] = useState("");
  const [picked, setPicked] = useState(null); // null = keep the current status
  const status = picked ?? c.status;
  const [more, setMore] = useState(false);
  const [fields, setFields] = useState({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const nameOf = nameFinder(data.team);
  const assignable = data.team.filter((u) => u.role === "agent" || u.role === "admin");
  const field = (k) => ({
    value: fields[k] ?? (c[k] == null ? "" : String(c[k])),
    onChange: (e) => setFields({ ...fields, [k]: e.target.value }),
  });

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await submitUpdate(me, c, { text, status, fields, ownerName: nameOf, defs: data.fields });
      setText("");
      setPicked(null);
      setFields({});
      setMore(false);
      setMsg("נשמר ✓");
      setTimeout(() => setMsg(null), 2500);
    } catch (e2) {
      setMsg(e2.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="block composer">
      <h3>עדכון חדש</h3>
      <form onSubmit={save} noValidate>
        <fieldset disabled={busy}>
          <textarea rows={3} placeholder="מה קרה? שיחה, פגישה, מייל, החלטה…" value={text} onChange={(e) => setText(e.target.value)} />
          <label className="inline-label">סטטוס
            <StatusSelect statuses={data.statuses} value={status} onChange={(v) => setPicked(v === c.status ? null : v)} />
          </label>
          {status !== c.status && <p className="hint">הסטטוס ישתנה מ"{c.status}" ל"{status}"</p>}

          <button type="button" className="link more-btn" onClick={() => setMore((m) => !m)}>
            {more ? "− פחות שדות" : `+ עדכון שדות (${["סוכן", ...data.fields.map((f) => f.label)].slice(0, 4).join(", ")}${data.fields.length > 3 ? "…" : ""})`}
          </button>
          {more && (
            <div className="form-inner">
              <label>סוכן אחראי
                <select {...field("owner")}>
                  <option value="">לא משויך</option>
                  {assignable.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
              </label>
              {data.fields.map((f) => (
                <label key={f.id} className={f.type === "longtext" ? "full" : ""}>{f.label}
                  <AnyFieldInput def={f} value={fields[`x:${f.id}`] ?? c.extra?.[f.id] ?? ""} onChange={(v) => setFields({ ...fields, [`x:${f.id}`]: v })} />
                </label>
              ))}
            </div>
          )}
          <div className="row">
            <button className="btn primary big">{busy ? "שומר…" : "שמור עדכון"}</button>
            {msg && <span className="muted">{msg}</span>}
          </div>
        </fieldset>
      </form>
    </section>
  );
}

/** One history line; the author (or an admin) can edit its text or delete it. */
function HistoryItem({ u, me }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(u.text ?? "");
  const [err, setErr] = useState(null);
  const mine = u.by === me.id || me.role === "admin";
  const editable = mine && u.kind !== "created";

  async function save() {
    setErr(null);
    try {
      await editUpdate(u.id, text);
      setEditing(false);
    } catch (e) {
      setErr(e.message);
    }
  }

  return (
    <li className={`k-${u.kind}`}>
      <div className="tl-meta">
        <strong>{u.by_name}</strong> <span className="muted small">{fmtDateTime(u.at)}</span>
        {u.edited_at && <span className="muted small"> · נערך</span>}
        {editable && !editing && (
          <span className="tl-actions">
            <button className="link small" onClick={() => { setText(u.text ?? ""); setEditing(true); }}>✎ ערוך</button>
            <button className="link small danger" onClick={() => confirm("למחוק את העדכון?") && deleteUpdate(u.id).catch((e) => setErr(e.message))}>מחק</button>
          </span>
        )}
      </div>
      {u.kind === "status" && <div className="tl-status">סטטוס: {u.from} ← <strong style={{ color: statusColor(u.to) }}>{u.to}</strong></div>}
      {editing ? (
        <div className="tl-edit">
          <textarea rows={3} autoFocus value={text} onChange={(e) => setText(e.target.value)} />
          <div className="row">
            <button className="btn primary small" onClick={save}>שמור</button>
            <button className="btn small" onClick={() => setEditing(false)}>ביטול</button>
          </div>
        </div>
      ) : u.kind === "status" ? (
        u.text && <div className="pre">{u.text}</div>
      ) : (
        <div className="pre">{describeUpdate(u)}</div>
      )}
      {err && <div className="error small">{err}</div>}
    </li>
  );
}

/** Edit customer details, or create a new customer. */
function DetailsForm({ data, me, customer, onDone, onCancel }) {
  const [form, setForm] = useState(() => ({ ...toForm(customer), owner: customer ? customer.owner ?? "" : me.id, status: customer?.status ?? data.statuses[0]?.name }));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const assignable = data.team.filter((u) => u.role === "agent" || u.role === "admin");
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      if (customer) {
        await updateCustomer(me, customer, form, data.fields, nameFinder(data.team));
        onDone();
      } else {
        onDone(await createCustomer(me, form, data.fields));
      }
    } catch (e2) {
      setMsg(e2.message);
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirm(`למחוק את ${customer.company}? אי אפשר לשחזר.`)) return;
    await deleteCustomer(customer.id);
    openCustomer(null);
  }

  return (
    <form onSubmit={save} noValidate>
      <fieldset disabled={busy} className="form-inner">
        <label>שם חברה *<input value={form.company} onChange={set("company")} required autoFocus={!customer} /></label>
        <label>סוכן אחראי
          <select value={form.owner} onChange={set("owner")}>
            <option value="">לא משויך</option>
            {assignable.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </label>
        <label>איש קשר<input value={form.contact_name} onChange={set("contact_name")} /></label>
        <label>תפקיד איש הקשר<input placeholder="מנכ״ל, רכש, IT…" value={form.contact_role} onChange={set("contact_role")} /></label>
        <label>טלפון<input dir="ltr" type="tel" inputMode="tel" value={form.phone} onChange={set("phone")} /></label>
        <label>מייל<input dir="ltr" type="email" inputMode="email" value={form.email} onChange={set("email")} /></label>
        <div className="full">
          <MoreEditor value={form.more} onChange={(more) => setForm({ ...form, more })} />
        </div>
        {data.fields.map((f) => (
          <label key={f.id} className={f.type === "longtext" ? "full" : ""}>{f.label}
            <AnyFieldInput def={f} value={form.extra[f.id]} onChange={(v) => setForm({ ...form, extra: { ...form.extra, [f.id]: v } })} />
          </label>
        ))}
        {!customer && (
          <label>סטטוס
            <StatusSelect statuses={data.statuses} value={form.status} onChange={(v) => setForm({ ...form, status: v })} />
          </label>
        )}
        <label className="full">הערות<textarea rows={3} value={form.notes} onChange={set("notes")} /></label>
        <div className="full row">
          <button className="btn primary">{busy ? "שומר…" : customer ? "שמור פרטים" : "צור לקוח"}</button>
          <button type="button" className="btn" onClick={onCancel}>ביטול</button>
          {msg && <span className="error small">{msg}</span>}
          <div className="spacer" />
          {customer && me.role === "admin" && <button type="button" className="link danger" onClick={remove}>מחק לקוח</button>}
        </div>
      </fieldset>
    </form>
  );
}
