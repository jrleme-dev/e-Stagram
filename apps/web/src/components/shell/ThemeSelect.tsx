"use client";

import { useSyncExternalStore } from "react";
import { IconMoon, IconMonitor, IconSun } from "@/components/ui";
import { aplicarTema, lerPreferencia, salvarPreferencia, type PreferenciaTema } from "@/lib/tema";
import s from "./shell.module.css";

const OPCOES: Array<{ id: PreferenciaTema; rotulo: string; icone: React.ReactNode }> = [
  { id: "claro", rotulo: "Claro", icone: <IconSun size={20} /> },
  { id: "escuro", rotulo: "Escuro", icone: <IconMoon size={20} /> },
  { id: "sistema", rotulo: "Sistema", icone: <IconMonitor size={20} /> },
];

const ouvintes = new Set<() => void>();
const assinar = (cb: () => void) => {
  ouvintes.add(cb);
  return () => { ouvintes.delete(cb); };
};

export function ThemeSelect() {
  // No servidor o valor é "sistema"; no cliente lê do aparelho, sem erro de hidratação.
  const atual = useSyncExternalStore(assinar, lerPreferencia, () => "sistema" as PreferenciaTema);

  function escolher(p: PreferenciaTema) {
    salvarPreferencia(p);
    aplicarTema(p);
    ouvintes.forEach((cb) => cb());
  }

  return (
    <div role="radiogroup" aria-label="Aparência" className={s.themeGroup}>
      {OPCOES.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={atual === o.id}
          className={s.themeOpt}
          onClick={() => escolher(o.id)}
        >
          {o.icone}
          <span>{o.rotulo}</span>
        </button>
      ))}
    </div>
  );
}
