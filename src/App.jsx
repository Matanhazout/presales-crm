import { useCallback, useEffect, useRef, useState } from "react";
import { logout, watchAuth, watchCustomers, watchProfile, watchUpdates, watchUsers } from "./db.js";
import { describeUpdate } from "./format.js";
import Login from "./pages/Login.jsx";
import Board from "./pages/Board.jsx";
import Customers from "./pages/Customers.jsx";
import CustomerPage from "./pages/CustomerPage.jsx";
import Updates from "./pages/Updates.jsx";
import Users from "./pages/Users.jsx";

// Tiny hash router (works on GitHub Pages): #/board, #/customers, #/customers/<id>, #/updates, #/users
function useRoute() {
  const read = () => (location.hash.slice(1) || "/board").split("/").filter(Boolean);
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => setRoute(read());
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  return route;
}

export default function App() {
  const [authUser, setAuthUser] = useState(undefined); // undefined = checking
  const [profile, setProfile] = useState(undefined);

  useEffect(() => watchAuth((u) => setAuthUser(u ?? null)), []);
  useEffect(() => {
    if (!authUser) {
      setProfile(authUser === null ? null : undefined);
      return;
    }
    // The profile doc is written right after sign-up, so it may arrive a moment later.
    return watchProfile(authUser.uid, (p) => setProfile(p), () => setProfile(null));
  }, [authUser]);

  if (authUser === undefined || (authUser && profile === undefined)) return <p className="center muted">טוען…</p>;
  if (!authUser) return <Login />;
  if (!profile) return <Waiting title="מכין את החשבון…" text="אם המסך הזה לא מתחלף, צאו והירשמו שוב." />;
  if (profile.role === "pending")
    return <Waiting title={`שלום ${profile.name}`} text="החשבון נוצר וממתין לאישור של מנהל. המסך יתעדכן אוטומטית כשתאושרו." />;
  if (profile.role === "disabled") return <Waiting title="החשבון חסום" text="פנו למנהל המערכת." />;
  return <Shell me={profile} />;
}

function Waiting({ title, text }) {
  return (
    <div className="center">
      <div className="card auth">
        <h1>Presales CRM</h1>
        <h3>{title}</h3>
        <p className="muted">{text}</p>
        <button className="btn" onClick={logout}>יציאה</button>
      </div>
    </div>
  );
}

function Shell({ me }) {
  const route = useRoute();
  const [customers, setCustomers] = useState(null);
  const [updates, setUpdates] = useState([]);
  const [team, setTeam] = useState([]);
  const [error, setError] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [unread, setUnread] = useState(0);
  const [notifyPerm, setNotifyPerm] = useState(() => ("Notification" in window ? Notification.permission : "unsupported"));
  const first = useRef(true);

  const announce = useCallback((u) => {
    const title = `${u.company} · ${u.by_name}`;
    const body = describeUpdate(u);
    setToasts((t) => [...t, { id: u.id, title, body, customerId: u.customer_id }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== u.id)), 8000);
    setUnread((n) => n + 1);
    if ("Notification" in window && Notification.permission === "granted" && document.visibilityState !== "visible") {
      const n = new Notification(title, { body, tag: `c${u.customer_id}`, lang: "he", dir: "rtl" });
      n.onclick = () => {
        focus();
        location.hash = `/customers/${u.customer_id}`;
      };
    }
  }, []);

  // Live data: Firestore pushes every change to every open browser instantly.
  useEffect(() => {
    const onErr = (e) => setError(e.message);
    const offs = [
      watchCustomers(setCustomers, onErr),
      watchUsers(setTeam, onErr),
      watchUpdates((list, snap) => {
        setUpdates(list);
        if (first.current) {
          first.current = false;
          return;
        }
        for (const ch of snap.docChanges())
          if (ch.type === "added" && !ch.doc.metadata.hasPendingWrites) {
            const u = list.find((x) => x.id === ch.doc.id);
            if (u && u.by !== me.id) announce(u);
          }
      }, onErr),
    ];
    return () => offs.forEach((off) => off());
  }, [announce, me.id]);

  const page = route[0];
  useEffect(() => {
    if (page === "updates") setUnread(0);
  }, [page, updates]);

  const data = { customers, updates, team };
  const props = { data, me };
  let content;
  if (!customers) content = <p className="muted">טוען…</p>;
  else if (page === "customers" && route[1]) content = <CustomerPage key={route[1]} id={route[1]} {...props} />;
  else if (page === "customers") content = <Customers {...props} />;
  else if (page === "updates") content = <Updates {...props} />;
  else if (page === "users") content = <Users {...props} />;
  else content = <Board {...props} />;

  const pending = team.filter((u) => u.role === "pending").length;

  return (
    <>
      <header className="topbar">
        <a href="#/board" className="brand">Presales CRM</a>
        <nav>
          <a href="#/board" className={!page || page === "board" ? "active" : ""}>לוח</a>
          <a href="#/customers" className={page === "customers" ? "active" : ""}>לקוחות</a>
          <a href="#/updates" className={page === "updates" ? "active" : ""}>
            עדכונים {unread > 0 && <span className="badge">{unread}</span>}
          </a>
          <a href="#/users" className={page === "users" ? "active" : ""}>
            {me.role === "admin" ? "משתמשים" : "צוות"}
            {me.role === "admin" && pending > 0 && <span className="badge">{pending}</span>}
          </a>
        </nav>
        <div className="spacer" />
        {notifyPerm === "default" && (
          <button className="btn small" onClick={async () => setNotifyPerm(await Notification.requestPermission())}>
            🔔 הפעל התראות
          </button>
        )}
        <span className="muted small hide-sm">{me.name}</span>
        <button className="link" onClick={logout}>יציאה</button>
      </header>

      {error && <div className="banner warn">שגיאה: {error}</div>}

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
