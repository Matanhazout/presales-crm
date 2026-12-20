import { describeUpdate, fmtDateTime } from "../format.js";

/** The team's updates board: new customers, status changes and notes — live. */
export default function Updates({ data }) {
  return (
    <div className="card narrow">
      <h2>לוח עדכונים</h2>
      <Feed updates={data.updates} showCompany />
      {!data.updates.length && <p className="muted">עוד אין עדכונים</p>}
    </div>
  );
}

export function Feed({ updates, showCompany }) {
  return (
    <ol className="feed">
      {updates.map((u) => (
        <li key={u.id} className={`feed-${u.kind}`}>
          <div className="muted small">
            {fmtDateTime(u.at)} · {u.by_name ?? "—"}
          </div>
          <div>
            {showCompany && (
              <a href={`#/customers/${u.customer_id}`}><strong>{u.company}</strong>: </a>
            )}
            <span className="pre">{describeUpdate(u)}</span>
          </div>
        </li>
      ))}
    </ol>
  );
}
