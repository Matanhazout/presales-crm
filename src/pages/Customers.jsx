import { useState } from "react";
import { fmtDate, fmtDateTime, fmtMoney } from "../api.js";
import { useData } from "../useData.js";

export default function Customers({ version }) {
  const { data } = useData("/customers", version);
  const [q, setQ] = useState("");
  if (!data) return <p className="muted">טוען…</p>;

  const list = data.filter((c) =>
    `${c.company} ${c.contact_name ?? ""} ${c.phone ?? ""} ${c.email ?? ""}`.toLowerCase().includes(q.toLowerCase()),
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
            <tr>
              <th>חברה</th><th>איש קשר</th><th>סטטוס</th><th>סוכן</th><th>שווי</th><th>צעד הבא</th><th>עודכן</th>
            </tr>
          </thead>
          <tbody>
            {list.map((c) => (
              <tr key={c.id} onClick={() => (location.hash = `/customers/${c.id}`)}>
                <td><strong>{c.company}</strong></td>
                <td>{c.contact_name ?? "—"}</td>
                <td><span className="pill">{c.status}</span></td>
                <td>{c.owner_name ?? "—"}</td>
                <td>{fmtMoney(c.value)}</td>
                <td>{c.next_step ? `${c.next_step} (${fmtDate(c.next_step_date)})` : "—"}</td>
                <td className="muted small">{fmtDateTime(c.updated_at)}</td>
              </tr>
            ))}
            {!list.length && (
              <tr><td colSpan={7} className="muted">אין לקוחות עדיין</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
