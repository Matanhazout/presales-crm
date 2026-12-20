import { useEffect, useState } from "react";
import { api, daysSince, fmtMoney } from "../api.js";
import { useData } from "../useData.js";
import { Feed } from "./Updates.jsx";

const EMPTY = { company: "", contact_name: "", phone: "", email: "", owner_id: "", value: "", next_step: "", next_step_date: "", notes: "" };

export default function CustomerPage({ id, user, version }) {
  const isNew = id === "new";
  const { data, reload } = useData(isNew ? null : `/customers/${id}`, version);
  const { data: statuses } = useData("/statuses");
  const { data: users } = useData("/users");
  const [form, setForm] = useState({ ...EMPTY, owner_id: String(user.id), status: "" });
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState(null);
  const [dirty, setDirty] = useState(false);

  // Fill the form from the server, unless the user is mid-edit.
  useEffect(() => {
    if (data && !dirty) {
      const c = data.customer;
      setForm(Object.fromEntries(Object.keys(EMPTY).map((k) => [k, c[k] == null ? "" : String(c[k])])));
    }
  }, [data, dirty]);

  if (!isNew && !data) return <p className="muted">טוען…</p>;
  const c = data?.customer;

  const set = (k) => (e) => {
    setDirty(true);
    setForm({ ...form, [k]: e.target.value });
  };

  async function save(e) {
    e.preventDefault();
    setMsg(null);
    try {
      if (isNew) {
        const r = await api("/customers", { method: "POST", body: form });
        location.hash = `/customers/${r.id}`;
      } else {
        await api(`/customers/${id}`, { method: "PATCH", body: form });
        setDirty(false);
        setMsg("נשמר ✓");
        reload();
      }
    } catch (err) {
      setMsg(err.message);
    }
  }

  async function changeStatus(status) {
    await api(`/customers/${id}`, { method: "PATCH", body: { status } });
    reload();
  }

  async function addNote(e) {
    e.preventDefault();
    await api(`/customers/${id}/notes`, { method: "POST", body: { text: note } });
    setNote("");
    reload();
  }

  async function remove() {
    if (!confirm(`למחוק את ${c.company}? אי אפשר לשחזר.`)) return;
    await api(`/customers/${id}`, { method: "DELETE" });
    location.hash = "/customers";
  }

  return (
    <div className="stack">
      {c && (
        <section className="card">
          <div className="row wrap">
            <h2>{c.company}</h2>
            <span className="muted">{c.owner_name ?? "לא משויך"} · {fmtMoney(c.value)} · {daysSince(c.status_changed_at)} ימים בסטטוס</span>
          </div>
          <div className="path">
            {statuses?.map((s, i) => {
              const cur = statuses.indexOf(c.status);
              const state = s === c.status ? "current" : i < cur && !s.startsWith("נסגר") ? "done" : "";
              return (
                <button key={s} className={`step ${state}`} disabled={s === c.status} onClick={() => changeStatus(s)}>
                  {state === "done" && "✓ "}{s}
                </button>
              );
            })}
          </div>
        </section>
      )}

      <div className="grid">
        <section className="card">
          <h3>{isNew ? "לקוח חדש" : "פרטים"}</h3>
          <form className="form" onSubmit={save}>
            <label>שם חברה *<input value={form.company} onChange={set("company")} required /></label>
            <label>סוכן אחראי
              <select value={form.owner_id} onChange={set("owner_id")}>
                <option value="">לא משויך</option>
                {users?.filter((u) => u.active).map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}
              </select>
            </label>
            <label>איש קשר<input value={form.contact_name} onChange={set("contact_name")} /></label>
            <label>טלפון<input dir="ltr" type="tel" value={form.phone} onChange={set("phone")} /></label>
            <label>מייל<input dir="ltr" type="email" value={form.email} onChange={set("email")} /></label>
            <label>שווי משוער (₪)<input dir="ltr" type="number" min="0" value={form.value} onChange={set("value")} /></label>
            {isNew && (
              <label>סטטוס
                <select value={form.status} onChange={set("status")}>
                  {statuses?.map((s) => <option key={s}>{s}</option>)}
                </select>
              </label>
            )}
            <label>הצעד הבא<input value={form.next_step} onChange={set("next_step")} /></label>
            <label>תאריך לצעד הבא<input type="date" value={form.next_step_date} onChange={set("next_step_date")} /></label>
            <label className="full">הערות<textarea rows={3} value={form.notes} onChange={set("notes")} /></label>
            <div className="full row">
              <button className="btn primary">{isNew ? "צור לקוח" : "שמור"}</button>
              {msg && <span className="muted">{msg}</span>}
              <div className="spacer" />
              {!isNew && user.is_admin && <button type="button" className="link danger" onClick={remove}>מחק לקוח</button>}
            </div>
          </form>
        </section>

        {!isNew && (
          <section className="card">
            <h3>היסטוריה ועדכונים</h3>
            <form onSubmit={addNote} className="stack">
              <textarea rows={2} placeholder="מה קרה? שיחה, פגישה, מייל…" value={note} onChange={(e) => setNote(e.target.value)} required />
              <button className="btn">הוסף עדכון</button>
            </form>
            <Feed updates={data.updates} />
          </section>
        )}
      </div>
    </div>
  );
}
