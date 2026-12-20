import { useState } from "react";
import { STATUSES } from "../config.js";
import { changeStatus } from "../github.js";
import { daysSince, fmtDate, fmtMoney, isClosed, isOverdue, statusColor } from "../format.js";

const STALE_DAYS = 14;

export default function Board({ data, patchCustomer, remember, session }) {
  const [owner, setOwner] = useState("all");
  const [showClosed, setShowClosed] = useState(false);
  const [dragNum, setDragNum] = useState(null);

  const list = data.customers.filter((c) => owner === "all" || c.owner === owner);
  const open = list.filter((c) => !isClosed(c.status));
  const stale = open.filter((c) => daysSince(c.status_changed_at) >= STALE_DAYS);
  const late = open.filter((c) => isOverdue(c.next_step_date));
  const pipeline = open.reduce((s, c) => s + (c.value || 0), 0);
  const won = list.filter((c) => c.status === "נסגר – זכייה").length;

  async function move(number, status) {
    const c = data.customers.find((x) => x.number === number);
    if (!c || c.status === status || !session.canWrite) return;
    patchCustomer(number, { status, status_changed_at: new Date().toISOString() });
    try {
      remember(await changeStatus(c, status));
    } catch (e) {
      patchCustomer(number, { status: c.status, status_changed_at: c.status_changed_at });
      alert(`השינוי נכשל: ${e.message}`);
    }
  }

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
          <option value={session.login}>הלקוחות שלי</option>
          {data.team.filter((u) => u.login !== session.login).map((u) => <option key={u.login} value={u.login}>{u.login}</option>)}
        </select>
        <label className="check">
          <input type="checkbox" checked={showClosed} onChange={(e) => setShowClosed(e.target.checked)} /> הצג סגורים
        </label>
        <div className="spacer" />
        {session.canWrite && <a className="btn primary" href="#/customers/new">+ לקוח חדש</a>}
      </section>

      <section className="board">
        {columns.map(({ name }) => {
          const col = list.filter((c) => c.status === name);
          return (
            <div
              key={name}
              className="column"
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => dragNum && move(dragNum, name)}
            >
              <h3>
                <span><i className="dot" style={{ background: statusColor(name) }} /> {name}</span>
                <span className="muted">{col.length}</span>
              </h3>
              {col.map((c) => {
                const days = daysSince(c.status_changed_at);
                return (
                  <article
                    key={c.number}
                    className="deal"
                    style={{ borderInlineStartColor: statusColor(name) }}
                    draggable={session.canWrite}
                    onDragStart={() => setDragNum(c.number)}
                  >
                    <a href={`#/customers/${c.number}`} className="deal-title">{c.company}</a>
                    <div className="row muted small">
                      <span className="who">
                        {c.ownerAvatar && <img src={c.ownerAvatar} alt="" className="avatar xs" />}
                        {c.owner ?? "לא משויך"}
                      </span>
                      <span>{fmtMoney(c.value)}</span>
                    </div>
                    {c.next_step && (
                      <div className={`small ${!isClosed(c.status) && isOverdue(c.next_step_date) ? "danger" : ""}`}>
                        ← {c.next_step} {c.next_step_date && `(${fmtDate(c.next_step_date)})`}
                      </div>
                    )}
                    <div className="row small">
                      <span className={!isClosed(c.status) && days >= STALE_DAYS ? "pill warn" : "muted"}>{days} ימים בשלב</span>
                      {session.canWrite && (
                        <select className="mini" value={c.status} onChange={(e) => move(c.number, e.target.value)} aria-label="שנה סטטוס">
                          {STATUSES.map((s) => <option key={s.name}>{s.name}</option>)}
                        </select>
                      )}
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
