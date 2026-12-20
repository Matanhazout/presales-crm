import { useCallback, useEffect, useState } from "react";
import { api, describeUpdate } from "./api.js";
import Login from "./pages/Login.jsx";
import Board from "./pages/Board.jsx";
import Customers from "./pages/Customers.jsx";
import CustomerPage from "./pages/CustomerPage.jsx";
import Updates from "./pages/Updates.jsx";
import Users from "./pages/Users.jsx";

// Tiny hash router: #/board, #/customers, #/customers/12, #/updates, #/users
function useRoute() {
  const [hash, setHash] = useState(location.hash.slice(1) || "/board");
  useEffect(() => {
    const on = () => setHash(location.hash.slice(1) || "/board");
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  return hash.split("/").filter(Boolean);
}

export default function App() {
  const [auth, setAuth] = useState(null); // { needsSetup, stage, user }
  const refreshAuth = useCallback(() => api("/me").then(setAuth), []);
  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  if (!auth) return null;
  if (auth.stage !== "full") return <Login auth={auth} onDone={refreshAuth} />;
  return <Shell user={auth.user} onLogout={refreshAuth} />;
}

function Shell({ user, onLogout }) {
  const route = useRoute();
  const [version, setVersion] = useState(0); // bump → pages reload their data
  const [toasts, setToasts] = useState([]);
  const [unread, setUnread] = useState(0);
  const [notifyPerm, setNotifyPerm] = useState(() => ("Notification" in window ? Notification.permission : "unsupported"));

  // Live updates from the server (Server-Sent Events).
  useEffect(() => {
    const es = new EventSource("/api/events");
    es.onmessage = (e) => {
      const ev = JSON.parse(e.data);
      setVersion((v) => v + 1);
      if (ev.type !== "update" || ev.update.user_id === user.id) return;

      const u = ev.update;
      const title = `${u.company} · ${u.user_name ?? ""}`;
      const body = describeUpdate(u);
      const id = u.id;
      setToasts((t) => [...t, { id, title, body, customerId: u.customer_id }]);
      setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 8000);
      setUnread((n) => n + 1);

      if ("Notification" in window && Notification.permission === "granted" && document.visibilityState !== "visible") {
        const n = new Notification(title, { body, tag: `c${u.customer_id}`, lang: "he", dir: "rtl" });
        n.onclick = () => {
          focus();
          location.hash = `/customers/${u.customer_id}`;
        };
      }
    };
    return () => es.close();
  }, [user.id]);

  const page = route[0];
  useEffect(() => {
    if (page === "updates") setUnread(0);
  }, [page, version]);

  async function logout() {
    await api("/logout", { method: "POST" });
    onLogout();
  }

  async function askNotify() {
    setNotifyPerm(await Notification.requestPermission());
  }

  let content;
  if (page === "customers" && route[1] === "new") content = <CustomerPage id="new" user={user} version={version} />;
  else if (page === "customers" && route[1]) content = <CustomerPage id={route[1]} user={user} version={version} />;
  else if (page === "customers") content = <Customers version={version} />;
  else if (page === "updates") content = <Updates version={version} />;
  else if (page === "users" && user.is_admin) content = <Users me={user} />;
  else content = <Board version={version} />;

  return (
    <>
      <header className="topbar">
        <a href="#/board" className="brand">Presales CRM</a>
        <nav>
          <a href="#/board" className={page === "board" || !page ? "active" : ""}>לוח</a>
          <a href="#/customers" className={page === "customers" ? "active" : ""}>לקוחות</a>
          <a href="#/updates" className={page === "updates" ? "active" : ""}>
            עדכונים {unread > 0 && <span className="badge">{unread}</span>}
          </a>
          {user.is_admin && <a href="#/users" className={page === "users" ? "active" : ""}>משתמשים</a>}
        </nav>
        <div className="spacer" />
        {notifyPerm === "default" && (
          <button className="btn small" onClick={askNotify}>🔔 הפעל התראות</button>
        )}
        <span className="muted hide-sm">{user.full_name}</span>
        <button className="link" onClick={logout}>יציאה</button>
      </header>

      <main className="container">{content}</main>

      <div className="toasts">
        {toasts.map((t) => (
          <a key={t.id} className="toast" href={`#/customers/${t.customerId}`}>
            <strong>{t.title}</strong>
            <span>{t.body}</span>
          </a>
        ))}
      </div>
    </>
  );
}
