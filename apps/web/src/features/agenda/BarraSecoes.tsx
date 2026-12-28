"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import s from "./agenda.module.css";

// Navegação por seções da Diária. Sem JavaScript os links ainda levam à âncora; com ele a rolagem é suave
// (imediata em "reduzir movimento") e a seção visível fica destacada. Nunca toca nos dados do quiz.
export function BarraSecoes({ secoes, icones }: { secoes: Array<{ id: string; rotulo: string }>; icones: ReactNode[] }) {
  const barra = useRef<HTMLElement>(null);
  const [ativa, setAtiva] = useState(secoes[0]?.id ?? "");

  useEffect(() => {
    const alvos = secoes.map((x) => document.getElementById(x.id)).filter((e): e is HTMLElement => e !== null);
    if (alvos.length === 0 || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(
      (entradas) => {
        const visivel = entradas.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (visivel) setAtiva(visivel.target.id);
      },
      { rootMargin: "-140px 0px -55% 0px", threshold: 0 },
    );
    alvos.forEach((a) => obs.observe(a));
    return () => obs.disconnect();
  }, [secoes]);

  // Revela a aba ativa dentro da própria barra, sem deslocar a página.
  useEffect(() => {
    const nav = barra.current;
    const link = nav?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!nav || !link) return;
    const area = nav.getBoundingClientRect();
    const item = link.getBoundingClientRect();
    if (item.left < area.left) nav.scrollLeft += item.left - area.left - 6;
    else if (item.right > area.right) nav.scrollLeft += item.right - area.right + 6;
  }, [ativa]);

  function ir(e: React.MouseEvent<HTMLAnchorElement>, id: string) {
    const alvo = document.getElementById(id);
    if (!alvo) return;
    e.preventDefault();
    const reduzido = document.documentElement.hasAttribute("data-quieto") || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    alvo.scrollIntoView({ behavior: reduzido ? "instant" : "smooth", block: "start" });
    setAtiva(id);
  }

  return (
    <nav ref={barra} className={s.barra} aria-label="Seções da edição">
      {secoes.map((x, i) => (
        <a key={x.id} href={`#${x.id}`} aria-current={ativa === x.id ? "true" : undefined} onClick={(e) => ir(e, x.id)}>
          {icones[i]}
          {x.rotulo}
        </a>
      ))}
    </nav>
  );
}
