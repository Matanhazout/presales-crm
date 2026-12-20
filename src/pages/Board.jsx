import { useState } from "react";
import { api, daysSince, fmtDate, fmtMoney, isClosed, isOverdue } from "../api.js";
import { useData } from "../useData.js";

const STALE_DAYS = 14;

export default function Board({ version }) {
  const { data: statuses } = useData("/statuses");
  const { data: customers, reload } = useData("/customers", version);
  const { data: users } = useData("/users");
  const [owner, setOwner] = useState("all");
  const [showClosed, setShowClosed] = useState(false);
  const [dragId, setDragId] = useState(null);

  if (!statuses || !customers) return <p className="muted">טוען…</p>;

  const list = customers.filter((c) => owner === "all" || String(c.owner_id) === owner);
  const open = list.filter((c) => !isClosed(c.status));
  const stale = open.filter((c) => daysSince(c.status_changed_at) >= STALE_DAYS);
  const late = open.filter((c) => isOverdue(c.next_step_date));
  const pipeline = open.reduce((s, c) => s + (c.value || 0), 0);
  const won = list.filter((c) => c.status === "נסגר – זכייה").length;

  async function move(id, status) {
    await api(`/customers/${id}`, { method: "PATCH", body: { status } });
    reload();
  }

  const columns = showClosed ? statuses : statuses.filter((s) => !isClosed(s));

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
          {users?.map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}
        </select>
        <label className="check">
          <input type="checkbox" checked={showClosed} onChange={(e) => setShowClosed(e.target.checked)} /> הצג סגורים
        </label>
        <div className="spacer" />
        <a className="btn primary" href="#/customers/new">+ לקוח חדש</a>
      </section>

      <section className="board">
        {columns.map((status) => {
          const col = list.filter((c) => c.status === status);
          return (
            <div
              key={status}
              className="column"
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => dragId && move(dragId, status)}
            >
              <h3>
                {status} <span className="muted">{col.length}</span>
              </h3>
              {col.map((c) => {
                const days = daysSince(c.status_changed_at);
                return (
                  <article key={c.id} className="deal" draggable onDragStart={() => setDragId(c.id)}>
                    <a href={`#/customers/${c.id}`} className="deal-title">{c.company}</a>
                    <div className="row muted small">
                      <span>{c.owner_name ?? "לא משויך"}</span>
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
                        {statuses.map((s) => <option key={s}>{s}</option>)}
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
