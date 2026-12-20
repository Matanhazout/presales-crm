import { useState } from "react";
import { customerColor, daysSince, isClosed, nameFinder, statusColor } from "../format.js";
import { openCustomer } from "../App.jsx";
import InstallApp from "./InstallApp.jsx";
import { moreOf } from "../db.js";

/** Right column: potential customers, most recently updated first. */
export default function CustomerList({ data, me, selected }) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("open"); // open | mine | all | <status>
  const nameOf = nameFinder(data.team);

  const list = data.customers.filter((c) => {
    if (filter === "open" && isClosed(c.status)) return false;
    if (filter === "mine" && c.owner !== me.id) return false;
    if (data.statuses.some((s) => s.name === filter) && c.status !== filter) return false;
    if (q && !`${c.company} ${c.contact_name ?? ""} ${c.phone ?? ""} ${c.email ?? ""} ${moreOf(c).map((x) => `${x.value} ${x.name ?? ""} ${x.email ?? ""}`).join(" ")}`.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  });

  return (
    <>
      <div className="pane-head">
        <h3>לקוחות <span className="muted small">({list.length})</span></h3>
        <button className="btn primary small" onClick={() => openCustomer("new")}>+ חדש</button>
      </div>
      <div className="list-tools">
        <input placeholder="חיפוש…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="open">פתוחים</option>
          <option value="mine">שלי</option>
          <option value="all">הכל</option>
          <optgroup label="לפי סטטוס">
            {data.statuses.map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
          </optgroup>
        </select>
      </div>
      <div className="only-phone"><InstallApp compact /></div>
      <ul className="clist">
        {list.map((c) => {
          return (
            <li key={c.id}>
              <button className={`citem ${selected === c.id ? "active" : ""}`} style={{ "--cc": customerColor(c.id) }} onClick={() => openCustomer(c.id)}>
                <span className="citem-top">
                  <span className="cname"><span className="avatar-c sm">{c.company.trim()[0]}</span><strong>{c.company}</strong></span>
                </span>
                <span className="citem-meta">
                  <span className="chip" style={{ background: statusColor(c.status) + "22", color: statusColor(c.status) }}>{c.status}</span>
                  <span className="muted small">{nameOf(c.owner)} · {daysSince(c.status_changed_at)} ימים</span>
                </span>
              </button>
            </li>
          );
        })}
        {!list.length && <li className="muted small pad">אין לקוחות להצגה</li>}
      </ul>
    </>
  );
}
