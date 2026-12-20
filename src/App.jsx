import { useCallback, useEffect, useRef, useState } from "react";
import { logout, watchAuth, watchCustomers, watchProfile, watchFields, watchStatuses, watchUpdates, watchUsers } from "./db.js";
import { STATUSES } from "./config.js";
import { describeUpdate, setStatusList } from "./format.js";
import Login from "./pages/Login.jsx";
import CustomerList from "./components/CustomerList.jsx";
import CustomerCard from "./components/CustomerCard.jsx";
import UpdatesPanel from "./components/UpdatesPanel.jsx";
import Settings from "./components/Settings.jsx";

// Selected customer lives in the URL hash: #/c/<id> or #/new
function useSelection() {
  const read = () => {
    const [, kind, id] = location.hash.split("/");
    return kind === "new" ? "new" : kind === "c" ? id : null;
  };
  const [sel, setSel] = useState(read);
  useEffect(() => {
    const on = () => setSel(read());
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  return sel;
}
export const openCustomer = (id) => (location.hash = id === "new" ? "/new" : id ? `/c/${id}` : "/");

export default function App() {
  const [authUser, setAuthUser] = useState(undefined); // undefined = checking
  const [profile, setProfile] = useState(undefined);

  useEffect(() => watchAuth((u) => setAuthUser(u ?? null)), []);
  useEffect(() => {
    if (!authUser) {
      setProfile(authUser === null ? null : undefined);
      return;
    }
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
  const selected = useSelection();
  const [customers, setCustomers] = useState(null);
  const [updates, setUpdates] = useState([]);
  const [team, setTeam] = useState([]);
  const [error, setError] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [fresh, setFresh] = useState(() => new Set()); // update ids that arrived live (highlighted)
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [statuses, setStatuses] = useState(STATUSES);
  const [fields, setFields] = useState([]); // custom card fields
  // phone only: which pane is showing (the bottom tab bar)
  // "customers" shows the list, or the open customer's card (with a back button)
  const [tab, setTab] = useState("customers");
  const [unread, setUnread] = useState(0);
  const first = useRef(true);

  const announce = useCallback((u) => {
    const title = `${u.company} · ${u.by_name}`;
    const body = describeUpdate(u);
    setToasts((t) => [...t, { id: u.id, title, body, customerId: u.customer_id }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== u.id)), 6000);
    if ("Notification" in window && Notification.permission === "granted" && document.visibilityState !== "visible") {
      const n = new Notification(title, { body, tag: `c${u.customer_id}`, lang: "he", dir: "rtl" });
      n.onclick = () => {
        focus();
        openCustomer(u.customer_id);
      };
    }
  }, []);

  // Live data: Firestore pushes every change to every open browser instantly.
  useEffect(() => {
    const onErr = (e) => setError(e.message);
    const offs = [
      watchCustomers(setCustomers, onErr),
      watchUsers(setTeam, onErr),
      watchFields(setFields, onErr),
      watchStatuses((list) => {
        setStatusList(list);
        setStatuses(list);
      }, onErr),
      watchUpdates((list, snap) => {
        setUpdates(list);
        if (first.current) {
          first.current = false;
          return;
        }
        for (const ch of snap.docChanges())
          if (ch.type === "added" && !ch.doc.metadata.hasPendingWrites) {
            const u = list.find((x) => x.id === ch.doc.id);
            if (u && u.by !== me.id) {
              announce(u);
              setFresh((s) => new Set(s).add(u.id));
              setUnread((n) => n + 1);
            }
          }
      }, onErr),
    ];
    return () => offs.forEach((off) => off());
  }, [announce, me.id]);

  const data = { customers: customers ?? [], updates, team, statuses, fields };
  // On a wide screen, show the most recently updated customer instead of an empty middle.
  const wide = typeof matchMedia !== "undefined" && matchMedia("(min-width: 1001px)").matches;
  const shown = selected ?? (wide ? data.customers[0]?.id ?? null : null);
  // On a phone: picking a customer (from the list or the updates board) opens its card inside "customers".
  useEffect(() => {
    if (selected) setTab("customers");
    document.querySelector(".pane-card")?.scrollTo(0, 0);
  }, [selected]);
  const go = (t) => {
    if (t === "feed") setUnread(0);
    // tapping "customers" while a card is open goes back to the list
    if (t === "customers" && tab === "customers" && selected) openCustomer(null);
    setTab(t);
  };
  const pending = me.role === "admin" ? team.filter((u) => u.role === "pending").length : 0;

  return (
    <div className="app">
      <header className="topbar">
        <span className="brand">Presales CRM</span>
        <div className="spacer" />
        <span className="muted small">{me.name}</span>
      </header>

      {error && <div className="banner warn">שגיאה: {error}</div>}

      {!customers ? (
        <p className="center muted">טוען…</p>
      ) : (
        <div className="panes" data-tab={tab} data-open={selected ? "card" : "list"}>
          <aside className="pane pane-list">
            <CustomerList data={data} me={me} selected={shown} />
          </aside>
          <main className="pane pane-card">
            {shown ? (
              <CustomerCard key={shown} id={shown} data={data} me={me} />
            ) : (
              <div className="empty">
                <h2>בחרו לקוח מהרשימה</h2>
                <p className="muted">או פתחו לקוח חדש</p>
                <button className="btn primary" onClick={() => openCustomer("new")}>+ לקוח חדש</button>
              </div>
            )}
          </main>
          <aside className="pane pane-feed" onClick={() => setUnread(0)}>
            <UpdatesPanel data={data} selected={shown} fresh={fresh} />
          </aside>
        </div>
      )}

      {tab === "settings" && (
        <div className="mobile-settings">
          <Settings data={data} me={me} />
        </div>
      )}

      <nav className="tabbar">
        <button className={tab === "customers" ? "on" : ""} onClick={() => go("customers")}><span>👥</span>לקוחות</button>
        <button className={tab === "feed" ? "on" : ""} onClick={() => go("feed")}>
          <span>🔔</span>עדכונים{unread > 0 && <i className="badge">{unread}</i>}
        </button>
        <button className={tab === "settings" ? "on" : ""} onClick={() => go("settings")}>
          <span>⚙</span>הגדרות{pending > 0 && <i className="badge">{pending}</i>}
        </button>
      </nav>

      <footer className={`settings-bar ${settingsOpen ? "open" : ""}`}>
        <button className="settings-toggle" onClick={() => setSettingsOpen((o) => !o)}>
          ⚙ הגדרות {pending > 0 && <span className="badge">{pending} ממתינים לאישור</span>}
          <span className="chev">{settingsOpen ? "▾" : "▴"}</span>
        </button>
        {settingsOpen && (
          <div className="settings-body">
            <Settings data={data} me={me} />
          </div>
        )}
      </footer>

      <div className="toasts">
        {toasts.map((t) => (
          <button key={t.id} className="toast" onClick={() => openCustomer(t.customerId)}>
            <strong>{t.title}</strong>
            <span>{t.body}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
