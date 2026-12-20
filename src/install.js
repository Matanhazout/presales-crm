// Installing the site as a phone app (PWA): Android/Chrome offer a real "Install" prompt;
// iPhone/iPad install from Safari's Share menu → "Add to Home Screen".
import { useEffect, useState } from "react";

if ("serviceWorker" in navigator && location.protocol === "https:")
  addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));

let deferred = null; // Android's saved install prompt
const listeners = new Set();
const notify = () => listeners.forEach((f) => f());
addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferred = e;
  notify();
});
addEventListener("appinstalled", () => {
  deferred = null;
  notify();
});

export const isInstalled = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

/** { mode: "installed" | "prompt" | "ios" | "none", install() } */
export function useInstall() {
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force((n) => n + 1);
    listeners.add(f);
    return () => listeners.delete(f);
  }, []);
  const mode = isInstalled() ? "installed" : deferred ? "prompt" : isIOS() ? "ios" : "none";
  return {
    mode,
    install: async () => {
      if (!deferred) return;
      deferred.prompt();
      await deferred.userChoice;
      deferred = null;
      notify();
    },
  };
}
