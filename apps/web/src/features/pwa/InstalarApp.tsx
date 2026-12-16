"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui";

type EventoInstalar = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

function assinarModo(cb: () => void) {
  const m = window.matchMedia("(display-mode: standalone)");
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
}
const instalado = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const ehIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

// Instalar o app (PWA): botão nativo quando o navegador oferece; senão, a instrução do aparelho.
export function InstalarApp() {
  const jaInstalado = useSyncExternalStore(assinarModo, instalado, () => false);
  const ios = useSyncExternalStore(() => () => undefined, ehIos, () => false);
  const [evento, setEvento] = useState<EventoInstalar | null>(null);

  useEffect(() => {
    const aoOferecer = (e: Event) => {
      e.preventDefault();
      setEvento(e as EventoInstalar);
    };
    const aoInstalar = () => setEvento(null);
    window.addEventListener("beforeinstallprompt", aoOferecer);
    window.addEventListener("appinstalled", aoInstalar);
    return () => {
      window.removeEventListener("beforeinstallprompt", aoOferecer);
      window.removeEventListener("appinstalled", aoInstalar);
    };
  }, []);

  if (jaInstalado) return <p>O e-Stagram já está instalado neste aparelho.</p>;
  if (evento) {
    return (
      <div>
        <p style={{ marginBottom: "var(--space-3)" }}>Instale para abrir o e-Stagram como um aplicativo, em tela cheia.</p>
        <Button
          onClick={async () => {
            const e = evento;
            setEvento(null);
            await e.prompt();
          }}
        >
          Instalar o app
        </Button>
      </div>
    );
  }
  return (
    <p>
      {ios
        ? "No iPhone ou iPad: toque em Compartilhar e depois em “Adicionar à Tela de Início”."
        : "Se o seu navegador permitir, use o menu dele e escolha “Instalar app” ou “Adicionar à tela inicial”."}
    </p>
  );
}
