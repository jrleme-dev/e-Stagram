"use client";

import { useEffect } from "react";

// Registra o service worker só em produção (em dev os arquivos não têm hash e o cache atrapalharia).
export function RegistrarSW() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => undefined);
  }, []);
  return null;
}
