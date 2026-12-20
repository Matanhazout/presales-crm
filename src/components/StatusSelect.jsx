import { useState } from "react";
import { saveStatuses } from "../db.js";
import { PALETTE, statusColor } from "../format.js";

const NEW = "__new__";

/**
 * Status dropdown built from the team's status list, with "+ new status" at the end:
 * the new status is added to the shared list for everyone and selected right away.
 */
export default function StatusSelect({ statuses, value, onChange, allowEmpty, emptyLabel = "ללא שינוי" }) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [err, setErr] = useState(null);

  async function add() {
    const n = name.trim();
    if (!n) return;
    setErr(null);
    try {
      if (!statuses.some((s) => s.name === n)) {
        const color = PALETTE[statuses.length % PALETTE.length];
        // keep "closed" statuses at the end of the list
        const open = statuses.filter((s) => !s.closed);
        const closed = statuses.filter((s) => s.closed);
        await saveStatuses([...open, { name: n, color }, ...closed]);
      }
      onChange(n);
      setAdding(false);
      setName("");
    } catch (e) {
      setErr(e.message);
    }
  }

  if (adding)
    return (
      <div className="status-add">
        <input autoFocus placeholder="שם הסטטוס החדש" value={name} maxLength={50}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), add())} />
        <button type="button" className="btn primary small" onClick={add}>הוסף</button>
        <button type="button" className="btn small" onClick={() => setAdding(false)}>ביטול</button>
        {err && <span className="error small">{err}</span>}
      </div>
    );

  return (
    <div className="status-select">
      <span className="swatch" style={{ background: value ? statusColor(value) : "transparent" }} />
      <select value={value ?? ""} onChange={(e) => (e.target.value === NEW ? setAdding(true) : onChange(e.target.value))}>
        {allowEmpty && <option value="">{emptyLabel}</option>}
        {statuses.map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
        <option value={NEW}>+ סטטוס חדש…</option>
      </select>
    </div>
  );
}
