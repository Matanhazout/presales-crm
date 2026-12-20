import { useState } from "react";
import { useInstall } from "../install.js";

/** "Install the app" — a real button on Android, step-by-step instructions on iPhone. */
export default function InstallApp({ compact }) {
  const { mode, install } = useInstall();
  const [hidden, setHidden] = useState(() => compact && localStorage.getItem("crm-install-hidden") === "1");
  const [showIos, setShowIos] = useState(!compact);

  if (mode === "installed") return compact ? null : <section className="card"><h3>אפליקציה</h3><p className="muted small">✓ האפליקציה מותקנת במכשיר הזה.</p></section>;
  if (hidden) return null;
  const hide = () => {
    localStorage.setItem("crm-install-hidden", "1");
    setHidden(true);
  };

  const body =
    mode === "prompt" ? (
      <>
        <p className="small">התקינו את ה-CRM כאפליקציה: אייקון במסך הבית, פתיחה במסך מלא.</p>
        <button className="btn primary" onClick={install}>📲 התקן אפליקציה</button>
      </>
    ) : mode === "ios" ? (
      <>
        <p className="small">התקינו את ה-CRM כאפליקציה באייפון:</p>
        {showIos ? (
          <ol className="ios-steps">
            <li>פתחו את האתר ב-<b>Safari</b></li>
            <li>לחצו על כפתור השיתוף <span className="ios-share">⬆︎</span> בתחתית המסך</li>
            <li>בחרו <b>"הוספה למסך הבית"</b> ואז <b>"הוסף"</b></li>
          </ol>
        ) : (
          <button className="btn primary small" onClick={() => setShowIos(true)}>📲 איך מתקינים?</button>
        )}
      </>
    ) : (
      <p className="muted small">כדי להתקין כאפליקציה פתחו את האתר בטלפון: ב-Chrome באנדרואיד, או ב-Safari באייפון.</p>
    );

  if (compact && mode === "none") return null;
  return (
    <section className={compact ? "install-banner" : "card"}>
      <div className="row">
        <h3>{compact ? "📲 התקנה כאפליקציה" : "אפליקציה לטלפון"}</h3>
        {compact && <button className="link small" onClick={hide}>לא עכשיו</button>}
      </div>
      {body}
    </section>
  );
}
