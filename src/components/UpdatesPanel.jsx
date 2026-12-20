import { customerColor, describeUpdate, fmtDateTime } from "../format.js";
import { openCustomer } from "../App.jsx";

/**
 * Left column: every update, grouped by customer. Customers are ordered by their latest
 * update (newest on top); inside each customer: who updated what and when, newest first.
 */
export default function UpdatesPanel({ data, selected, fresh }) {
  const names = new Map(data.customers.map((c) => [c.id, c.company]));
  const groups = new Map();
  for (const u of data.updates) {
    // updates arrive newest-first, so the first one seen sets the group's order
    if (!groups.has(u.customer_id)) groups.set(u.customer_id, []);
    groups.get(u.customer_id).push(u);
  }

  return (
    <>
      <div className="pane-head">
        <h3>לוח עדכונים</h3>
      </div>
      <div className="feed-groups">
        {[...groups].map(([cid, items]) => (
          <section key={cid} className={`fgroup ${selected === cid ? "active" : ""}`} style={{ "--cc": customerColor(cid) }}>
            <button className="fgroup-head" onClick={() => names.has(cid) && openCustomer(cid)}>
              <span className="cname"><span className="avatar-c sm">{(names.get(cid) ?? items[0].company).trim()[0]}</span><strong>{names.get(cid) ?? items[0].company}</strong></span>
              <span className="muted small">{fmtDateTime(items[0].at)}</span>
            </button>
            <ol>
              {items.slice(0, 5).map((u) => (
                <li key={u.id} className={`fitem k-${u.kind} ${fresh.has(u.id) ? "fresh" : ""}`}>
                  <span className="fwho">{u.by_name}</span>
                  <span className="fwhen muted">{fmtDateTime(u.at)}</span>
                  <span className="ftext">{describeUpdate(u)}{u.edited_at && <span className="muted"> (נערך)</span>}</span>
                </li>
              ))}
              {items.length > 5 && (
                <li className="muted small more">
                  <button className="link small" onClick={() => openCustomer(cid)}>+ עוד {items.length - 5} בכרטיס הלקוח</button>
                </li>
              )}
            </ol>
          </section>
        ))}
        {!groups.size && <p className="muted small pad">עוד אין עדכונים</p>}
      </div>
    </>
  );
}
