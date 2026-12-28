"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Casca do cartão com tema: define o tema (cor e animações vêm de temas-post.css pelo atributo data-tema-post) e começa a
 * animação quando o cartão aparece na tela (dois ciclos e para). `ja` liga na hora (prévia do compositor); trocar a key repete.
 * Sem "Remover animações" nem movimento reduzido: o CSS global já desliga as animações nesses casos.
 */
export function TemaAnimado({ id, ja = false, children }: { id: string; ja?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (ja || typeof IntersectionObserver === "undefined") {
      el.setAttribute("data-anima", "1");
      return;
    }
    const io = new IntersectionObserver((itens) => {
      if (itens.some((i) => i.isIntersecting)) {
        el.setAttribute("data-anima", "1");
        io.disconnect();
      }
    }, { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, [ja]);
  return <div ref={ref} data-tema-post={id}>{children}</div>;
}
