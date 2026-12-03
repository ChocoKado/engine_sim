"use client";

import { useEffect, useState } from "react";
import { OFFLINE_BUILD_ID } from "../lib/offline-assets";

const workerPath = "/engine-sim-sw.js";

export function OfflineStatus() {
  const [status, setStatus] = useState<string | null>("準備離線");

  useEffect(() => {
    if (!OFFLINE_BUILD_ID || !window.isSecureContext || !("serviceWorker" in navigator)) {
      setStatus(null);
      return;
    }

    const workers = navigator.serviceWorker;
    const observed = new Set<ServiceWorker>();
    let registration: ServiceWorkerRegistration | undefined;
    let disposed = false;
    let failed = false;

    function refresh() {
      if (disposed) return;
      const active = workers.controller && new URL(workers.controller.scriptURL);
      if (active && active.pathname === workerPath && active.searchParams.get("build") === OFFLINE_BUILD_ID) {
        setStatus(navigator.onLine ? "可離線" : "離線中");
      } else if (registration?.waiting) {
        setStatus("新版待啟用");
      } else if (failed || [...observed].some((worker) => worker.state === "redundant")) {
        setStatus("離線未就緒");
      }
    }

    function observe() {
      const worker = registration?.installing ?? registration?.waiting;
      if (worker && !observed.has(worker)) {
        observed.add(worker);
        worker.addEventListener("statechange", refresh);
      }
      refresh();
    }

    workers.addEventListener("controllerchange", refresh);
    window.addEventListener("online", refresh);
    window.addEventListener("offline", refresh);
    refresh();
    void workers.register(`${workerPath}?build=${OFFLINE_BUILD_ID}`, { updateViaCache: "none" }).then((created) => {
      if (disposed) return;
      registration = created;
      registration.addEventListener("updatefound", observe);
      observe();
    }).catch(() => {
      failed = true;
      refresh();
    });

    return () => {
      disposed = true;
      registration?.removeEventListener("updatefound", observe);
      for (const worker of observed) worker.removeEventListener("statechange", refresh);
      workers.removeEventListener("controllerchange", refresh);
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", refresh);
    };
  }, []);

  if (!OFFLINE_BUILD_ID || !status) return null;
  return <span className="preview-status offline-status" role="status">{status}</span>;
}
