import { describeUpdate, fmtDateTime } from "../api.js";
import { useData } from "../useData.js";

/** The team's updates board: every status change, new customer and note, live. */
export default function Updates({ version }) {
  const { data } = useData("/updates", version);
  if (!data) return <p className="muted">טוען…</p>;
  return (
    <div className="card narrow">
      <h2>לוח עדכונים</h2>
      <Feed updates={data} showCompany />
      {!data.length && <p className="muted">עוד אין עדכונים</p>}
    </div>
  );
}

export function Feed({ updates, showCompany }) {
  return (
    <ol className="feed">
      {updates.map((u) => (
        <li key={u.id} className={`feed-${u.kind}`}>
          <div className="muted small">
            {fmtDateTime(u.created_at)} · {u.user_name ?? "—"}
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
