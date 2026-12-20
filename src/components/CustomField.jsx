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

export const isPhone = (v) => /^[+\d][\d\s\-()]{6,}$/.test(v ?? "");

/** Link for a free-text value: phone → call, email → mail, address → open. */
export function smartValue(v) {
  if (isPhone(v)) return <a dir="ltr" href={`tel:${v.replace(/[^\d+]/g, "")}`}>{v}</a>;
  if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) return <a dir="ltr" href={`mailto:${v}`}>{v}</a>;
  if (/^(https?:\/\/|www\.)\S+$/i.test(v)) return <a dir="ltr" href={/^https?:/i.test(v) ? v : `https://${v}`} target="_blank" rel="noreferrer">{v}</a>;
  return v;
}

/** Edit a customer's extra bubbles: a title and a value each, add / remove freely. */
export function MoreEditor({ value, onChange }) {
  const set = (i, patch) => onChange(value.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <div className="more-edit">
      {value.map((x, i) => (
        <div key={i} className="more-row">
          <input className="more-label" placeholder="כותרת (טלפון, מייל…)" value={x.label} onChange={(e) => set(i, { label: e.target.value })} />
          <input className="more-value" placeholder="מספר / ערך" value={x.value} onChange={(e) => set(i, { value: e.target.value })} />
          <button type="button" className="link danger" title="הסר" onClick={() => onChange(value.filter((_, j) => j !== i))}>✕</button>
          <input className="more-name" placeholder="שם" value={x.name ?? ""} onChange={(e) => set(i, { name: e.target.value })} />
          <input className="more-role" placeholder="תפקיד" value={x.role ?? ""} onChange={(e) => set(i, { role: e.target.value })} />
        </div>
      ))}
      <button type="button" className="btn small" onClick={() => onChange([...value, { label: "טלפון", value: "", name: "", role: "" }])}>+ הוסף בועה</button>
    </div>
  );
}

/** One bubble with every person we talk to: name, job title and phone. Tapping a row calls. */
export function CallList({ people }) {
  return (
    <div className="fact wide call-box">
      <dt>אנשי קשר {people.some((p) => p.phone) && <span className="muted">· לחצו להתקשרות</span>}</dt>
      <dd>
        {people.length ? (
          <ul className="call-list">
            {people.map((p, i) => {
              const inner = (
                <>
                  <span className="call-who">
                    <strong>{p.name || "ללא שם"}</strong>
                    {p.role && <span className="muted"> · {p.role}</span>}
                  </span>
                  {p.phone && <span className="call-num" dir="ltr">📞 {p.phone}</span>}
                </>
              );
              return (
                <li key={i}>
                  {p.phone ? <a className="call-row" href={`tel:${p.phone.replace(/[^\d+]/g, "")}`}>{inner}</a> : <div className="call-row">{inner}</div>}
                </li>
              );
            })}
          </ul>
        ) : (
          <span className="muted">—</span>
        )}
      </dd>
    </div>
  );
}
