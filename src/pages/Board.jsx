import { useState } from "react";
import { STATUSES } from "../config.js";
import { changeStatus } from "../db.js";
import { daysSince, fmtDate, fmtMoney, isClosed, isOverdue, nameFinder, statusColor } from "../format.js";

const STALE_DAYS = 14;

export default function Board({ data, me }) {
  const [owner, setOwner] = useState("all");
  const [showClosed, setShowClosed] = useState(false);
  const [dragId, setDragId] = useState(null);

  const list = data.customers.filter((c) => owner === "all" || c.owner === owner);
  const open = list.filter((c) => !isClosed(c.status));
  const stale = open.filter((c) => daysSince(c.status_changed_at) >= STALE_DAYS);
  const late = open.filter((c) => isOverdue(c.next_step_date));
  const pipeline = open.reduce((s, c) => s + (c.value || 0), 0);
  const won = list.filter((c) => c.status === "נסגר – זכייה").length;

  // Firestore applies the change locally at once and syncs it to everyone.
  function move(id, status) {
    const c = data.customers.find((x) => x.id === id);
    if (!c || c.status === status) return;
    changeStatus(me, c, status).catch((e) => alert(`השינוי נכשל: ${e.message}`));
  }

  const nameOf = nameFinder(data.team);
  const columns = STATUSES.filter((s) => showClosed || !s.closed);

  return (
    <>
      <section className="kpis">
        <Kpi label="עסקאות פתוחות" value={open.length} />
        <Kpi label="שווי פתוח" value={fmtMoney(pipeline)} />
        <Kpi label="זכיות" value={won} tone="good" />
        <Kpi label={`תקועות ${STALE_DAYS}+ ימים`} value={stale.length} tone={stale.length ? "warn" : ""} />
        <Kpi label="צעד הבא באיחור" value={late.length} tone={late.length ? "bad" : ""} />
      </section>

      <section className="toolbar">
        <select value={owner} onChange={(e) => setOwner(e.target.value)}>
          <option value="all">כל הסוכנים</option>
          <option value={me.id}>הלקוחות שלי</option>
          {data.team.filter((u) => u.id !== me.id && u.role !== "pending").map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
        <label className="check">
          <input type="checkbox" checked={showClosed} onChange={(e) => setShowClosed(e.target.checked)} /> הצג סגורים
        </label>
        <div className="spacer" />
        <a className="btn primary" href="#/customers/new">+ לקוח חדש</a>
      </section>

      <section className="board">
        {columns.map(({ name }) => {
          const col = list.filter((c) => c.status === name);
          return (
            <div
              key={name}
              className="column"
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => dragId && move(dragId, name)}
            >
              <h3>
                <span><i className="dot" style={{ background: statusColor(name) }} /> {name}</span>
                <span className="muted">{col.length}</span>
              </h3>
              {col.map((c) => {
                const days = daysSince(c.status_changed_at);
                return (
                  <article
                    key={c.id}
                    className="deal"
                    style={{ borderInlineStartColor: statusColor(name) }}
                    draggable
                    onDragStart={() => setDragId(c.id)}
                  >
                    <a href={`#/customers/${c.id}`} className="deal-title">{c.company}</a>
                    <div className="row muted small">
                      <span>{nameOf(c.owner)}</span>
                      <span>{fmtMoney(c.value)}</span>
                    </div>
                    {c.next_step && (
                      <div className={`small ${!isClosed(c.status) && isOverdue(c.next_step_date) ? "danger" : ""}`}>
                        ← {c.next_step} {c.next_step_date && `(${fmtDate(c.next_step_date)})`}
                      </div>
                    )}
                    <div className="row small">
                      <span className={!isClosed(c.status) && days >= STALE_DAYS ? "pill warn" : "muted"}>{days} ימים בשלב</span>
                      <select className="mini" value={c.status} onChange={(e) => move(c.id, e.target.value)} aria-label="שנה סטטוס">
                        {STATUSES.map((s) => <option key={s.name}>{s.name}</option>)}
                      </select>
                    </div>
                  </article>
                );
              })}
            </div>
          );
        })}
      </section>
    </>
  );
}

function Kpi({ label, value, tone = "" }) {
  return (
    <div className={`card kpi ${tone}`}>
      <span className="muted small">{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
