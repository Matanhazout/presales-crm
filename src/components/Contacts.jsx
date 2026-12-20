import { useState } from "react";
import { kindOf, moreOf, updateCustomer } from "../db.js";
import { nameFinder } from "../format.js";
import { smartValue } from "./CustomField.jsx";

const telHref = (p) => `tel:${p.replace(/[^\d+]/g, "")}`;
const emptyContact = { name: "", role: "", phone: "", email: "" };
const emptyFree = { label: "", value: "" };

/**
 * The customer's people and extra bubbles, edited right on the card.
 * - Contact: name, job title, phone (tap to call) and email (tap to write), each with a quick copy button.
 * - Free bubble: a title and the value under it.
 * The main contact (contact_name / contact_role / phone / email) is the first contact.
 * Every save goes through updateCustomer, so it is logged in the history like any details edit.
 */
export default function ContactsBlock({ c, data, me, toForm, general, onEditDetails }) {
  const more = moreOf(c);
  const hasMain = !!(c.contact_name || c.contact_role || c.phone || c.email);
  const contacts = [
    ...(hasMain ? [{ key: "main", name: c.contact_name ?? "", role: c.contact_role ?? "", phone: c.phone ?? "", email: c.email ?? "" }] : []),
    ...more
      .map((x, i) => ({ x, i }))
      .filter(({ x }) => kindOf(x) === "contact")
      .map(({ x, i }) => ({ key: i, name: x.name ?? "", role: x.role ?? "", phone: x.value ?? "", email: x.email ?? "" })),
  ];
  const free = more.map((x, i) => ({ ...x, key: i })).filter((x) => kindOf(x) === "free");

  const [editing, setEditing] = useState(null); // { kind: "contact" | "free", key: "main" | index | "new" }
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  async function save(change) {
    setBusy(true);
    setErr(null);
    const form = toForm(c);
    change(form);
    try {
      await updateCustomer(me, c, form, data.fields, nameFinder(data.team));
      setEditing(null);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  const setMain = (f, d) => Object.assign(f, { contact_name: d.name, contact_role: d.role, phone: d.phone, email: d.email });
  const saveContact = (key, d) =>
    save((f) => {
      const item = { kind: "contact", label: "טלפון", value: d.phone, name: d.name, role: d.role, email: d.email };
      if (key === "main" || (key === "new" && !hasMain)) setMain(f, d);
      else if (key === "new") f.more.push(item);
      else f.more[key] = item;
    });
  const saveFree = (key, d) =>
    save((f) => {
      const item = { kind: "free", label: d.label, value: d.value };
      if (key === "new") f.more.push(item);
      else f.more[key] = item;
    });
  const remove = (key, what) => {
    if (!confirm(`למחוק את ${what}?`)) return;
    save((f) => {
      if (key === "main") setMain(f, emptyContact);
      else f.more.splice(key, 1);
    });
  };
  const isEditing = (kind, key) => editing?.kind === kind && editing.key === key;

  return (
    <div className="contacts-block">
      <div className="cb-title">👥 אנשי קשר</div>
      <ul className="contact-list">
        {contacts.map((p) =>
          isEditing("contact", p.key) ? (
            <li key={p.key}><ContactForm init={p} busy={busy} onSave={(d) => saveContact(p.key, d)} onCancel={() => setEditing(null)} /></li>
          ) : (
            <li key={p.key} className="contact-card">
              <div className="cc-head">
                <span><strong>{p.name || "ללא שם"}</strong>{p.role && <span className="muted"> · {p.role}</span>}</span>
                <Tools onEdit={() => setEditing({ kind: "contact", key: p.key })} onDelete={() => remove(p.key, p.name || "איש הקשר")} />
              </div>
              {p.phone && (
                <div className="cc-line">
                  <a className="cc-call" dir="ltr" href={telHref(p.phone)}>📞 {p.phone}</a>
                  <CopyBtn text={p.phone} />
                </div>
              )}
              {p.email && (
                <div className="cc-line">
                  <a className="cc-mail" dir="ltr" href={`mailto:${p.email}`}>✉ {p.email}</a>
                  <CopyBtn text={p.email} />
                </div>
              )}
            </li>
          ),
        )}
        {isEditing("contact", "new") && (
          <li><ContactForm init={emptyContact} busy={busy} onSave={(d) => saveContact("new", d)} onCancel={() => setEditing(null)} /></li>
        )}
        {!contacts.length && !isEditing("contact", "new") && <li className="muted small">אין אנשי קשר עדיין</li>}
      </ul>

      <div className="cb-title cb-general">📋 כללי</div>
      <dl className="free-grid">
          {free.map((x) =>
            isEditing("free", x.key) ? (
              <FreeForm key={x.key} init={x} busy={busy} onSave={(d) => saveFree(x.key, d)} onCancel={() => setEditing(null)} />
            ) : (
              <div key={x.key} className="fact free-fact">
                <dt>{x.label}<Tools onEdit={() => setEditing({ kind: "free", key: x.key })} onDelete={() => remove(x.key, `"${x.label}"`)} /></dt>
                <dd>
                  {smartValue(x.value)}
                  <CopyBtn text={x.value} />
                </dd>
              </div>
            ),
          )}
          {isEditing("free", "new") && <FreeForm init={emptyFree} busy={busy} onSave={(d) => saveFree("new", d)} onCancel={() => setEditing(null)} />}
          {general}
        </dl>

      {!editing && (
        <div className="card-actions">
          <button className="btn small" onClick={() => setEditing({ kind: "contact", key: "new" })}>👤 + איש קשר</button>
          <button className="btn small" onClick={() => setEditing({ kind: "free", key: "new" })}>📝 + בועה חופשית</button>
          <button className="btn small" onClick={onEditDetails}>✎ עריכת פרטים</button>
        </div>
      )}
      {err && <p className="error small">{err}</p>}
    </div>
  );
}

function Tools({ onEdit, onDelete }) {
  return (
    <span className="cc-tools">
      <button type="button" className="icon-btn" title="ערוך" onClick={onEdit}>✎</button>
      <button type="button" className="icon-btn danger" title="מחק" onClick={onDelete}>✕</button>
    </span>
  );
}

/** Copies text to the clipboard; shows ✓ for a moment. */
function CopyBtn({ text }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const t = document.createElement("textarea");
      t.value = text;
      document.body.appendChild(t);
      t.select();
      document.execCommand("copy");
      t.remove();
    }
    setDone(true);
    setTimeout(() => setDone(false), 1500);
  }
  return (
    <button type="button" className={`copy-btn ${done ? "done" : ""}`} title="העתק" onClick={copy}>
      {done ? "✓ הועתק" : "העתק"}
    </button>
  );
}

function ContactForm({ init, busy, onSave, onCancel }) {
  const [d, setD] = useState({ name: init.name, role: init.role, phone: init.phone, email: init.email });
  const set = (k) => (e) => setD({ ...d, [k]: e.target.value });
  return (
    <form className="bubble-form" noValidate onSubmit={(e) => { e.preventDefault(); onSave(d); }}>
      <fieldset disabled={busy}>
        <input placeholder="שם" value={d.name} onChange={set("name")} autoFocus />
        <input placeholder="תפקיד (מנכ״ל, רכש, IT…)" value={d.role} onChange={set("role")} />
        <input dir="ltr" type="tel" inputMode="tel" placeholder="טלפון" value={d.phone} onChange={set("phone")} />
        <input dir="ltr" type="email" inputMode="email" placeholder="מייל" value={d.email} onChange={set("email")} />
        <div className="row">
          <button className="btn primary small">{busy ? "שומר…" : "שמור"}</button>
          <button type="button" className="btn small" onClick={onCancel}>ביטול</button>
        </div>
      </fieldset>
    </form>
  );
}

function FreeForm({ init, busy, onSave, onCancel }) {
  const [d, setD] = useState({ label: init.label, value: init.value });
  return (
    <form className="bubble-form free" noValidate onSubmit={(e) => { e.preventDefault(); onSave(d); }}>
      <fieldset disabled={busy}>
        <input placeholder="כותרת (פקס, כתובת, ח.פ…)" value={d.label} onChange={(e) => setD({ ...d, label: e.target.value })} autoFocus />
        <textarea rows={2} placeholder="הנתון" value={d.value} onChange={(e) => setD({ ...d, value: e.target.value })} />
        <div className="row">
          <button className="btn primary small">{busy ? "שומר…" : "שמור"}</button>
          <button type="button" className="btn small" onClick={onCancel}>ביטול</button>
        </div>
      </fieldset>
    </form>
  );
}
