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

/** How a custom field's value is shown on the card (phones/emails/links are clickable). */
export function fieldDisplay(def, v) {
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
