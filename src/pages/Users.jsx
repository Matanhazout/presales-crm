import { useState } from "react";
import { api } from "../api.js";
import { useData } from "../useData.js";

export default function Users({ me }) {
  const { data: users, reload } = useData("/users");
  const [form, setForm] = useState({ full_name: "", username: "", password: "", is_admin: false });
  const [msg, setMsg] = useState(null);

  async function add(e) {
    e.preventDefault();
    setMsg(null);
    try {
      await api("/users", { method: "POST", body: form });
      setMsg(`נוצר. שלחו ל-${form.full_name} את שם המשתמש והסיסמה; בכניסה הראשונה יסרוק QR לאימות דו-שלבי.`);
      setForm({ full_name: "", username: "", password: "", is_admin: false });
      reload();
    } catch (err) {
      setMsg(err.message);
    }
  }

  async function patch(u, body, confirmText) {
    if (confirmText && !confirm(confirmText)) return;
    try {
      await api(`/users/${u.id}`, { method: "PATCH", body });
      reload();
    } catch (err) {
      alert(err.message);
    }
  }

  function resetPassword(u) {
    const password = prompt(`סיסמה חדשה ל-${u.full_name} (8 תווים לפחות):`);
    if (password) patch(u, { password });
  }

  return (
    <div className="stack narrow">
      <section className="card">
        <h2>משתמשים</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>שם</th><th>משתמש</th><th>תפקיד</th><th>אימות דו-שלבי</th><th>מצב</th><th /></tr>
            </thead>
            <tbody>
              {users?.map((u) => (
                <tr key={u.id} className={u.active ? "" : "muted"}>
                  <td>{u.full_name}</td>
                  <td dir="ltr">{u.username}</td>
                  <td>{u.is_admin ? "מנהל" : "סוכן"}</td>
                  <td>{u.has_2fa ? "✓ מוגדר" : "ממתין לכניסה ראשונה"}</td>
                  <td>{u.active ? "פעיל" : "מושבת"}</td>
                  <td className="actions">
                    <button className="link" onClick={() => resetPassword(u)}>סיסמה</button>
                    <button className="link" onClick={() => patch(u, { reset2fa: true }, `לאפס את האימות הדו-שלבי של ${u.full_name}? (למשל אם החליף טלפון)`)}>איפוס 2FA</button>
                    {u.id !== me.id && (
                      <button className="link" onClick={() => patch(u, { active: !u.active })}>{u.active ? "השבת" : "הפעל"}</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h3>משתמש חדש</h3>
        <form className="form" onSubmit={add}>
          <label>שם מלא<input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} required /></label>
          <label>שם משתמש<input dir="ltr" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} required /></label>
          <label>סיסמה ראשונית<input dir="ltr" minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required /></label>
          <label className="check"><input type="checkbox" checked={form.is_admin} onChange={(e) => setForm({ ...form, is_admin: e.target.checked })} /> מנהל</label>
          <div className="full"><button className="btn primary">צור משתמש</button></div>
        </form>
        {msg && <p className="muted">{msg}</p>}
      </section>
    </div>
  );
}
