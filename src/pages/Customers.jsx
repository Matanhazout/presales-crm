import { useState } from "react";
import { fmtDate, fmtDateTime, fmtMoney, statusColor } from "../format.js";

export default function Customers({ data }) {
  const nameOf = (u) => (u ? data.team.find((t) => t.username === u)?.name ?? u : "—");
  const [q, setQ] = useState("");
  const list = data.customers.filter((c) =>
    `${c.company} ${c.contact_name ?? ""} ${c.phone ?? ""} ${c.email ?? ""} ${nameOf(c.owner)}`.toLowerCase().includes(q.toLowerCase()),
  );

  return (
    <>
      <section className="toolbar">
        <input placeholder="חיפוש לקוח…" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="spacer" />
        <a className="btn primary" href="#/customers/new">+ לקוח חדש</a>
      </section>
      <div className="card table-wrap">
        <table>
          <thead>
            <tr><th>חברה</th><th>איש קשר</th><th>סטטוס</th><th>סוכן</th><th>שווי</th><th>צעד הבא</th><th>עודכן</th></tr>
          </thead>
          <tbody>
            {list.map((c) => (
              <tr key={c.number} onClick={() => (location.hash = `/customers/${c.number}`)}>
                <td><strong>{c.company}</strong></td>
                <td>{c.contact_name ?? "—"}</td>
                <td><span className="pill" style={{ background: statusColor(c.status) + "22", color: statusColor(c.status) }}>{c.status}</span></td>
                <td>{nameOf(c.owner)}</td>
                <td>{fmtMoney(c.value)}</td>
                <td>{c.next_step ? `${c.next_step} (${fmtDate(c.next_step_date)})` : "—"}</td>
                <td className="muted small">{fmtDateTime(c.updated_at)}</td>
              </tr>
            ))}
            {!list.length && <tr><td colSpan={7} className="muted">אין לקוחות עדיין</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
