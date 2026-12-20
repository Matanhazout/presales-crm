import { useCallback, useEffect, useRef, useState } from "react";
import { POLL_MS } from "./config.js";
import { clearToken, ensureLabels, getToken, listCollaborators, listCustomers, login, recentComments, repoUrl } from "./github.js";
import { plain } from "./format.js";
import Login from "./pages/Login.jsx";
import Board from "./pages/Board.jsx";
import Customers from "./pages/Customers.jsx";
import CustomerPage from "./pages/CustomerPage.jsx";
import Updates from "./pages/Updates.jsx";
import Users from "./pages/Users.jsx";

// Tiny hash router (works on GitHub Pages): #/board, #/customers, #/customers/12, #/updates, #/users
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
  const [session, setSession] = useState(undefined); // undefined = checking, null = logged out

  useEffect(() => {
    const token = getToken();
    if (!token) return setSession(null);
    login(token)
      .then(setSession)
      .catch(() => {
        clearToken();
        setSession(null);
      });
  }, []);

  if (session === undefined) return <p className="center muted">טוען…</p>;
  if (!session) return <Login onLogin={setSession} />;
  return (
    <Shell
      session={session}
      onLogout={() => {
        clearToken();
        setSession(null);
      }}
    />
  );
}

function Shell({ session, onLogout }) {
  const route = useRoute();
  const [data, setData] = useState({ customers: null, comments: [], team: [], version: 0 });
  const [error, setError] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [unread, setUnread] = useState(0);
  const [notifyPerm, setNotifyPerm] = useState(() => ("Notification" in window ? Notification.permission : "unsupported"));
  const seen = useRef(null); // ids already shown, so only new activity pops up
  // GitHub's issue list lags a few seconds behind writes. Keep our own recent writes
  // and prefer them until the list catches up, so the board does not jump back.
  const recent = useRef(new Map()); // number -> { customer, at }

  const announce = useCallback((title, body, number) => {
    const id = `${number}-${Date.now()}-${Math.random()}`;
    setToasts((t) => [...t, { id, title, body, number }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 8000);
    setUnread((n) => n + 1);
    if ("Notification" in window && Notification.permission === "granted" && document.visibilityState !== "visible") {
      const n = new Notification(title, { body, tag: `c${number}`, lang: "he", dir: "rtl" });
      n.onclick = () => {
        focus();
        location.hash = `/customers/${number}`;
      };
    }
  }, []);

  const refresh = useCallback(async () => {
    try {
      const [fetched, comments, team] = await Promise.all([listCustomers(), recentComments(), listCollaborators().catch(() => [])]);
      setError(null);

      const now = Date.now();
      const customers = [...fetched];
      for (const [number, { customer, at }] of recent.current) {
        const i = customers.findIndex((c) => c.number === number);
        const caughtUp = i >= 0 && customers[i].updated_at >= customer.updated_at;
        if (caughtUp || now - at > 60_000) recent.current.delete(number);
        else if (i >= 0) customers[i] = customer;
        else customers.unshift(customer);
      }

      // Detect activity by other people since the last check.
      const byNumber = new Map(customers.map((c) => [c.number, c]));
      if (seen.current) {
        for (const c of comments)
          if (!seen.current.has(`c${c.id}`) && c.author !== session.login)
            announce(`${byNumber.get(c.number)?.company ?? "לקוח"} · ${c.author}`, plain(c.body).slice(0, 140), c.number);
        for (const c of customers)
          if (!seen.current.has(`i${c.number}`) && c.createdBy !== session.login)
            announce(`לקוח חדש · ${c.createdBy}`, `${c.company} (${c.status})`, c.number);
      }
      seen.current = new Set([...comments.map((c) => `c${c.id}`), ...customers.map((c) => `i${c.number}`)]);

      setData((d) => ({ customers, comments, team, version: d.version + 1 }));
    } catch (e) {
      if (e.status === 401) onLogout();
      else setError(e.message);
    }
  }, [announce, onLogout, session.login]);

  // First load (+ create labels once), then poll.
  useEffect(() => {
    if (session.canWrite) ensureLabels().catch(() => {});
    refresh();
    const t = setInterval(() => document.visibilityState === "visible" && refresh(), POLL_MS);
    const onFocus = () => refresh();
    addEventListener("focus", onFocus);
    return () => {
      clearInterval(t);
      removeEventListener("focus", onFocus);
    };
  }, [refresh, session.canWrite]);

  /** Optimistic local change (e.g. drag on the board) before the server confirms. */
  const patchCustomer = useCallback((number, patch) => {
    setData((d) => ({ ...d, customers: d.customers?.map((c) => (c.number === number ? { ...c, ...patch } : c)) }));
  }, []);

  /** Records a customer as just written by us (see `recent`) and shows it right away. */
  const remember = useCallback((customer) => {
    recent.current.set(customer.number, { customer, at: Date.now() });
    seen.current?.add(`i${customer.number}`);
    setData((d) => {
      const exists = d.customers?.some((c) => c.number === customer.number);
      const customers = exists ? d.customers.map((c) => (c.number === customer.number ? customer : c)) : [customer, ...(d.customers ?? [])];
      return { ...d, customers };
    });
  }, []);

  const page = route[0];
  useEffect(() => {
    if (page === "updates") setUnread(0);
  }, [page, data.version]);

  const props = { data, refresh, patchCustomer, remember, session };
  let content;
  if (!data.customers) content = <p className="muted">טוען נתונים מ-GitHub…</p>;
  else if (page === "customers" && route[1]) content = <CustomerPage key={route[1]} id={route[1]} {...props} />;
  else if (page === "customers") content = <Customers {...props} />;
  else if (page === "updates") content = <Updates {...props} />;
  else if (page === "users") content = <Users {...props} />;
  else content = <Board {...props} />;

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
          <a href="#/users" className={page === "users" ? "active" : ""}>צוות</a>
        </nav>
        <div className="spacer" />
        {notifyPerm === "default" && (
          <button className="btn small" onClick={async () => setNotifyPerm(await Notification.requestPermission())}>
            🔔 הפעל התראות
          </button>
        )}
        <a href={repoUrl} target="_blank" rel="noreferrer" className="muted small hide-sm">הנתונים ב-GitHub ↗</a>
        <img src={session.avatar} alt="" className="avatar" title={session.login} />
        <button className="link" onClick={onLogout}>יציאה</button>
      </header>

      {!session.canWrite && <div className="banner">יש לך הרשאת צפייה בלבד בריפו הנתונים.</div>}
      {session.twoFactor === false && (
        <div className="banner warn">
          אין לך אימות דו-שלבי בחשבון GitHub.{" "}
          <a href="https://github.com/settings/security" target="_blank" rel="noreferrer">הפעל עכשיו</a>
        </div>
      )}
      {error && <div className="banner warn">שגיאה בטעינה: {error}</div>}

      <main className="container">{content}</main>

      <div className="toasts">
        {toasts.map((t) => (
          <a key={t.id} className="toast" href={`#/customers/${t.number}`}>
            <strong>{t.title}</strong>
            <span>{t.body}</span>
          </a>
        ))}
      </div>
    </>
  );
}
