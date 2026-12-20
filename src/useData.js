import { useEffect, useState } from "react";
import { api } from "./api.js";

/** Loads `path`, and reloads whenever `version` changes (live updates). */
export function useData(path, version = 0) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!path) return;
    let alive = true;
    api(path)
      .then((d) => alive && setData(d))
      .catch((e) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [path, version, tick]);
  return { data, error, reload: () => setTick((t) => t + 1) };
}
