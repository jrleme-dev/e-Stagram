"use client";

import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import s from "./ui.module.css";

type Aba = { id: string; rotulo: string };
type Props = { abas: Aba[]; ativa: string; onChange: (id: string) => void; rotulo: string; children?: ReactNode };

// Padrão WAI-ARIA: setas/Home/End movem e ativam; só a aba ativa entra na ordem de Tab.
export function Tabs({ abas, ativa, onChange, rotulo, children }: Props) {
  const base = useId();
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  function onKey(e: KeyboardEvent, i: number) {
    let prox = -1;
    if (e.key === "ArrowRight") prox = (i + 1) % abas.length;
    else if (e.key === "ArrowLeft") prox = (i - 1 + abas.length) % abas.length;
    else if (e.key === "Home") prox = 0;
    else if (e.key === "End") prox = abas.length - 1;
    if (prox < 0) return;
    e.preventDefault();
    onChange(abas[prox].id);
    refs.current[prox]?.focus();
  }

  return (
    <>
      <div className={s.tabs} role="tablist" aria-label={rotulo}>
        {abas.map((a, i) => (
          <button
            key={a.id}
            ref={(el) => { refs.current[i] = el; }}
            role="tab"
            type="button"
            id={`${base}-${a.id}`}
            aria-selected={a.id === ativa}
            aria-controls={`${base}-painel`}
            tabIndex={a.id === ativa ? 0 : -1}
            className={s.tab}
            onClick={() => onChange(a.id)}
            onKeyDown={(e) => onKey(e, i)}
          >
            {a.rotulo}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${base}-painel`} aria-labelledby={`${base}-${ativa}`}>
        {children}
      </div>
    </>
  );
}
