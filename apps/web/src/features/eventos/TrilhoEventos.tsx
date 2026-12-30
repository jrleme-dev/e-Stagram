"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { IconArrowLeft, IconArrowRight, IconButton, IconCalendarStar } from "@/components/ui";
import { useOnline } from "@/lib/conectividade";
import s from "./faixa.module.css";

/** Moldura da faixa: cabeçalho, setas (computador), teclado e rolagem horizontal. Sem animação nem avanço automático. */
export function TrilhoEventos({ total, children }: { total: number; children: ReactNode }) {
  const online = useOnline();
  const trilho = useRef<HTMLUListElement>(null);
  const [pontas, setPontas] = useState({ inicio: true, fim: false });
  const varios = total > 1;

  const medir = useCallback(() => {
    const el = trilho.current;
    if (!el) return;
    const inicio = el.scrollLeft < 2;
    const fim = el.scrollLeft >= el.scrollWidth - el.clientWidth - 2;
    setPontas((p) => (p.inicio === inicio && p.fim === fim ? p : { inicio, fim }));
  }, []);

  useEffect(() => {
    const el = trilho.current;
    if (!el || !varios) return;
    const obs = new ResizeObserver(medir); // observar já dispara a primeira medida
    obs.observe(el);
    return () => obs.disconnect();
  }, [medir, varios, total, online]);

  function mover(cartoes: number) {
    const el = trilho.current;
    const [a, b] = el ? [el.children[0], el.children[1]] : [];
    if (!el || !(a instanceof HTMLElement) || !(b instanceof HTMLElement)) return;
    el.scrollBy({ left: cartoes * (b.offsetLeft - a.offsetLeft), behavior: "instant" });
  }

  function tecla(ev: KeyboardEvent<HTMLUListElement>) {
    // Só com o foco na própria faixa: dentro de um cartão ou da folha do lembrete as teclas são deles.
    if (ev.target !== ev.currentTarget || ev.altKey || ev.ctrlKey || ev.metaKey) return;
    const passos = { ArrowLeft: -1, ArrowRight: 1, Home: -total, End: total }[ev.key];
    if (passos === undefined) return;
    ev.preventDefault();
    mover(passos);
  }

  // Sem conexão a faixa sai: horário de evento desatualizado é pior que nenhum.
  if (!online) return null;
  return (
    <section className={s.faixa} aria-labelledby="proximos-eventos">
      <div className={s.cab}>
        <h2 id="proximos-eventos" className={s.cabTitulo}><IconCalendarStar size={20} /> Próximos eventos</h2>
        <Link href="/eventos" className={s.todos} aria-label="Ver todos os eventos">Ver todos</Link>
        {varios && !(pontas.inicio && pontas.fim) ? (
          <div className={s.setas}>
            <IconButton label="Evento anterior" icon={<IconArrowLeft size={20} />} onClick={() => mover(-1)} disabled={pontas.inicio} />
            <IconButton label="Próximo evento" icon={<IconArrowRight size={20} />} onClick={() => mover(1)} disabled={pontas.fim} />
          </div>
        ) : null}
      </div>
      <ul
        ref={trilho} className={s.trilho} onScroll={varios ? medir : undefined} onKeyDown={varios ? tecla : undefined}
        tabIndex={varios ? 0 : undefined} aria-label={varios ? "Próximos eventos. Use as setas do teclado para navegar" : undefined}
      >
        {children}
      </ul>
    </section>
  );
}
