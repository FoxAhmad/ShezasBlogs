"use client";

import { useEffect } from "react";

// Tells the server a visitor is online — once per browser tab session.
export function VisitNotifier() {
  useEffect(() => {
    try {
      if (sessionStorage.getItem("visit-notified")) return;
      sessionStorage.setItem("visit-notified", "1");
    } catch {
      return;
    }
    fetch("/api/visit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        path: window.location.pathname,
        referrer: document.referrer,
      }),
      keepalive: true,
    }).catch(() => {});
  }, []);

  return null;
}
