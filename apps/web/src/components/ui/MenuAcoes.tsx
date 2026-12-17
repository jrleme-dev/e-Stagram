"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { IconButton } from "./IconButton";
import { IconMore } from "./icons";
import s from "./ui.module.css";
import { cx } from "./cx";

export type ItemMenu = { rotulo: string; aoSelecionar: () => void; icone?: ReactNode; perigo?: boolean };

/** Menu de três pontos (padrão WAI-ARIA "menu button"): Enter/Espaço/seta abrem, setas movem, Esc e clique fora fecham. */
export function MenuAcoes({ label, itens }: { label: string; itens: ItemMenu[] }) {
  const id = useId();
  const [aberto, setAberto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!aberto) return;
    const ativos = () => Array.from(raiz.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    ativos()[0]?.focus();
    const fora = (e: PointerEvent) => { if (!raiz.current?.contains(e.target as Node)) setAberto(false); };
    document.addEventListener("pointerdown", fora);
    return () => document.removeEventListener("pointerdown", fora);
  }, [aberto]);

  function teclas(e: KeyboardEvent<HTMLDivElement>) {
    if (!aberto) return;
    const ativos = Array.from(raiz.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    const i = ativos.indexOf(document.activeElement as HTMLElement);
    if (e.key === "Escape") { e.stopPropagation(); setAberto(false); botao.current?.focus(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); ativos[(i + 1) % ativos.length]?.focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); ativos[(i - 1 + ativos.length) % ativos.length]?.focus(); }
    else if (e.key === "Tab") setAberto(false);
  }

  if (itens.length === 0) return null;
  return (
    <div ref={raiz} className={s.menuAcoes} onKeyDown={teclas}>
      <span ref={(el) => { botao.current = el?.querySelector("button") ?? null; }} className={s.menuAcoesBotao}>
        <IconButton label={label} icon={<IconMore />} aria-haspopup="menu" aria-expanded={aberto} aria-controls={aberto ? id : undefined} onClick={() => setAberto((v) => !v)} />
      </span>
      {aberto ? (
        <div id={id} role="menu" aria-label={label} className={s.menuLista}>
          {itens.map((it) => (
            <button
              key={it.rotulo}
              type="button"
              role="menuitem"
              className={cx(s.menuItem, it.perigo && s.menuItemPerigo)}
              onClick={() => { setAberto(false); it.aoSelecionar(); }}
            >
              {it.icone}
              {it.rotulo}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
