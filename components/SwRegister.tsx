"use client";

import { useEffect } from "react";

export default function SwRegister() {
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    const bust = async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== "cube-lab-v7").map((k) => caches.delete(k)));
      await navigator.serviceWorker.register("/sw.js?v=7");
      const ready = await navigator.serviceWorker.ready;
      await ready.update();
    };
    bust().catch(() => {});
  }, []);
  return null;
}
