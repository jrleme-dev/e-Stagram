"use client";

import { useSyncExternalStore } from "react";
import { IconButton, IconMoon, IconSun } from "@/components/ui";
import { aplicarTema, salvarPreferencia } from "@/lib/tema";

const assinar = (cb: () => void) => {
  const mq = matchMedia("(prefers-color-scheme: dark)");
  const obs = new MutationObserver(cb);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  mq.addEventListener("change", cb);
  return () => { obs.disconnect(); mq.removeEventListener("change", cb); };
};
const escuroAgora = () => {
  const t = document.documentElement.dataset.theme;
  return t ? t === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
};

// Atalho do topo: alterna claro/escuro. A escolha completa (inclui "Sistema") fica em Preferências.
export function AlternarTema({ className }: { className?: string }) {
  const escuro = useSyncExternalStore(assinar, escuroAgora, () => true);
  return (
    <IconButton
      className={className}
      label={escuro ? "Mudar para o tema claro" : "Mudar para o tema escuro"}
      icon={escuro ? <IconSun size={24} /> : <IconMoon size={24} />}
      onClick={() => { const p = escuro ? "claro" : "escuro"; salvarPreferencia(p); aplicarTema(p); }}
    />
  );
}
