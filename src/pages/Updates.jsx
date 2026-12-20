import { isStatusComment } from "../github.js";
import { fmtDateTime, plain } from "../format.js";

/** The team's updates board: status changes, new customers and notes, newest first. */
export default function Updates({ data }) {
  const byNumber = new Map(data.customers.map((c) => [c.number, c]));
  const nameOf = (u) => data.team.find((t) => t.username === u)?.name ?? u ?? "—";
  const items = [
    ...data.comments.map((c) => ({
      key: `c${c.id}`,
      at: c.created_at,
      who: nameOf(c.author),
      number: c.number,
      kind: isStatusComment(c.body) ? "status" : "note",
      text: plain(c.body),
    })),
    ...data.customers.map((c) => ({
      key: `i${c.number}`,
      at: c.created_at,
      who: nameOf(c.createdBy),
      number: c.number,
      kind: "created",
      text: "לקוח חדש נפתח",
    })),
  ]
    .filter((i) => byNumber.has(i.number))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 150);

  return (
    <div className="card narrow">
      <h2>לוח עדכונים</h2>
      <Feed items={items} names={byNumber} />
      {!items.length && <p className="muted">עוד אין עדכונים</p>}
    </div>
  );
}

export function Feed({ items, names }) {
  return (
    <ol className="feed">
      {items.map((u) => (
        <li key={u.key} className={`feed-${u.kind}`}>
          <div className="muted small">
            {fmtDateTime(u.at)} · {u.who ?? "—"}
          </div>
          <div>
            {names && (
              <a href={`#/customers/${u.number}`}><strong>{names.get(u.number)?.company}</strong>: </a>
            )}
            <span className="pre">{u.text}</span>
          </div>
        </li>
      ))}
    </ol>
  );
}
