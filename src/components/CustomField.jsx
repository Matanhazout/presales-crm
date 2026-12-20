import { fmtDate } from "../format.js";

/** Input for one custom field, by its type. */
export function FieldInput({ def, value, onChange }) {
  const p = { value: value ?? "", onChange: (e) => onChange(e.target.value) };
  switch (def.type) {
    case "longtext":
      return <textarea rows={3} {...p} />;
    case "number":
      return <input dir="ltr" type="number" inputMode="decimal" {...p} />;
    case "date":
      return <input type="date" {...p} />;
    case "phone":
      return <input dir="ltr" type="tel" inputMode="tel" {...p} />;
    case "email":
      return <input dir="ltr" type="email" inputMode="email" {...p} />;
    case "link":
      return <input dir="ltr" type="text" inputMode="url" placeholder="www…" {...p} />;
    case "select":
      return (
        <select {...p}>
          <option value="">—</option>
          {(def.options ?? []).map((o) => <option key={o}>{o}</option>)}
          {value && !(def.options ?? []).includes(value) && <option>{value}</option>}
        </select>
      );
    default:
      return <input {...p} />;
  }
}

/** Input for a field that may hold several values: one row per value, "+ הוסף" adds a row. */
export function AnyFieldInput({ def, value, onChange }) {
  if (!def.multi) return <FieldInput def={def} value={Array.isArray(value) ? value.join(", ") : value} onChange={onChange} />;
  const list = Array.isArray(value) ? value : value ? [value] : [];
  const rows = list.length ? list : [""];
  return <MultiRows rows={rows} onChange={onChange} add="+ הוסף" render={(v, set) => <FieldInput def={def} value={v} onChange={set} />} />;
}

/** A list of small inputs with ✕ on each and an add link. */
export function MultiRows({ rows, onChange, add, render }) {
  return (
    <div className="multi">
      {rows.map((v, i) => (
        <div key={i} className="multi-row">
          {render(v, (nv) => onChange(rows.map((x, j) => (j === i ? nv : x))))}
          {rows.length > 1 && <button type="button" className="link danger" title="הסר" onClick={() => onChange(rows.filter((_, j) => j !== i))}>✕</button>}
        </div>
      ))}
      <button type="button" className="link small" onClick={() => onChange([...rows, ""])}>{add}</button>
    </div>
  );
}

/** How a custom field's value is shown on the card (phones/emails/links are clickable). */
export function fieldDisplay(def, v) {
  if (Array.isArray(v)) {
    const parts = v.map((x) => fieldDisplay({ ...def, multi: false }, x)).filter(Boolean);
    return parts.length ? <span className="multi-show">{parts.map((p, i) => <span key={i}>{p}</span>)}</span> : null;
  }
  if (v == null || v === "") return null;
  switch (def.type) {
    case "date":
      return fmtDate(v);
    case "phone":
      return <a dir="ltr" href={`tel:${v}`}>{v}</a>;
    case "email":
      return <a dir="ltr" href={`mailto:${v}`}>{v}</a>;
    case "link": {
      const href = /^https?:\/\//i.test(v) ? v : `https://${v}`;
      return <a dir="ltr" href={href} target="_blank" rel="noreferrer">{v.replace(/^https?:\/\//i, "")}</a>;
    }
    case "longtext":
      return <span className="pre">{v}</span>;
    default:
      return v;
  }
}

const emptyContact = () => ({ name: "", role: "", phones: [""], email: "" });

/** Edit the customer's contacts: any number of people, each with a role, several phones and an email. */
export function ContactsEditor({ value, onChange }) {
  const list = value.length ? value : [emptyContact()];
  const set = (i, patch) => onChange(list.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <div className="contacts-edit">
      {list.map((x, i) => (
        <div key={i} className="contact-edit">
          <div className="contact-edit-head">
            <input placeholder="שם איש הקשר" value={x.name} onChange={(e) => set(i, { name: e.target.value })} />
            <input placeholder="תפקיד (מנכ״ל, רכש…)" value={x.role} onChange={(e) => set(i, { role: e.target.value })} />
            <button type="button" className="link danger" title="הסר איש קשר" onClick={() => onChange(list.filter((_, j) => j !== i))}>✕</button>
          </div>
          <MultiRows rows={x.phones?.length ? x.phones : [""]} add="+ טלפון נוסף" onChange={(phones) => set(i, { phones })}
            render={(v, s) => <input dir="ltr" type="tel" inputMode="tel" placeholder="טלפון" value={v} onChange={(e) => s(e.target.value)} />} />
          <input dir="ltr" type="email" inputMode="email" placeholder="מייל" value={x.email} onChange={(e) => set(i, { email: e.target.value })} />
        </div>
      ))}
      <button type="button" className="btn small" onClick={() => onChange([...list, emptyContact()])}>+ איש קשר</button>
    </div>
  );
}

/** Contacts as shown on the card. */
export function ContactsView({ contacts }) {
  if (!contacts.length) return <p className="muted small">אין אנשי קשר עדיין</p>;
  return (
    <ul className="contacts">
      {contacts.map((x, i) => (
        <li key={i}>
          <div><strong>{x.name || "ללא שם"}</strong>{x.role && <span className="muted"> · {x.role}</span>}</div>
          <div className="contact-links">
            {x.phones.map((p) => <a key={p} dir="ltr" href={`tel:${p}`}>📞 {p}</a>)}
            {x.email && <a dir="ltr" href={`mailto:${x.email}`}>✉ {x.email}</a>}
          </div>
        </li>
      ))}
    </ul>
  );
}
