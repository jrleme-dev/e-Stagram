"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { Avatar, Button } from "@/components/ui";
import { marcarCartaoVisto, ocultarCartao } from "./acoes";
import { tituloCartao, type CartaoAniversario as Cartao } from "./tipos";
import s from "./aniversarios.module.css";

// Posições fixas da arte (balões e confete): decoração pura, sem dado do usuário. As cores vêm de tokens (--brand-*, --accent-*).
const BALOES = [
  { x: 8, cor: "var(--brand-c1)", atraso: 0 },
  { x: 24, cor: "var(--accent-destaque)", atraso: 160 },
  { x: 78, cor: "var(--brand-c2)", atraso: 80 },
  { x: 92, cor: "var(--status-success)", atraso: 240 },
] as const;
const CONFETES = [
  { x: 14, y: 12, r: 20, cor: "var(--status-warning)" }, { x: 33, y: 6, r: -30, cor: "var(--brand-c3)" },
  { x: 46, y: 18, r: 45, cor: "var(--accent-info)" }, { x: 60, y: 8, r: 10, cor: "var(--brand-c1)" },
  { x: 71, y: 20, r: -15, cor: "var(--status-success)" }, { x: 86, y: 10, r: 35, cor: "var(--accent-destaque)" },
  { x: 5, y: 30, r: 60, cor: "var(--brand-c2)" }, { x: 95, y: 32, r: -50, cor: "var(--status-warning)" },
] as const;

/**
 * Cartão do dia de aniversário (post do sistema criado pelo banco). A animação (balões e confete) toca duas vezes quando o
 * cartão aparece na tela e para; depois de tocada uma vez para a pessoa (estado `visto` no banco, vale em web e Android) o cartão
 * fica parado. "Remover animações" e movimento reduzido já são tratados pelo CSS global.
 */
export function CartaoAniversario({ postId, cartao, real }: { postId: string; cartao: Cartao; real: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [fase, setFase] = useState<"espera" | "toca" | "parado">(cartao.visto ? "parado" : "espera");
  const [oculto, setOculto] = useState(false);
  const [pendente, iniciar] = useTransition();
  const avisou = useRef(false);

  useEffect(() => {
    if (fase !== "espera") return;
    const el = ref.current;
    if (!el) return;
    const tocar = () => {
      setFase("toca");
      if (real && !avisou.current) {
        avisou.current = true;
        void marcarCartaoVisto(postId);
      }
    };
    if (typeof IntersectionObserver === "undefined") {
      tocar();
      return;
    }
    const io = new IntersectionObserver((itens) => {
      if (itens.some((i) => i.isIntersecting)) {
        tocar();
        io.disconnect();
      }
    }, { threshold: 0.5 });
    io.observe(el);
    return () => io.disconnect();
  }, [fase, postId, real]);

  if (oculto) return null;
  const { pessoas } = cartao;
  const unica = pessoas.length === 1 ? pessoas[0]! : null;
  const minha = pessoas.find((p) => p.eu);

  return (
    <div ref={ref} className={s.cartao} data-fase={fase}>
      <div className={s.arte} aria-hidden="true">
        <svg viewBox="0 0 100 40" preserveAspectRatio="none" focusable="false">
          {CONFETES.map((c, i) => (
            <rect key={i} className={s.confete} x={c.x} y={c.y} width="2.4" height="1.2" rx="0.3" fill={c.cor} transform={`rotate(${c.r} ${c.x} ${c.y})`} style={{ animationDelay: `${i * 90}ms` }} />
          ))}
        </svg>
        {BALOES.map((b, i) => (
          <span key={i} className={s.balao} style={{ left: `${b.x}%`, color: b.cor, animationDelay: `${b.atraso}ms` }}>
            <svg viewBox="0 0 24 40" focusable="false">
              <ellipse cx="12" cy="13" rx="10" ry="12" fill="currentColor" />
              <path d="M12 25 l-2.4 3.2 h4.8 z" fill="currentColor" />
              <path d="M12 28 q-3 5 0 9 q3 3 0 3" fill="none" stroke="var(--border-control)" strokeWidth="1" />
              <ellipse cx="8" cy="8" rx="2.2" ry="3.6" fill="var(--bg-surface)" opacity="0.35" />
            </svg>
          </span>
        ))}
      </div>
      <div className={s.conteudo}>
        <div className={unica ? s.avatarGrande : s.avatares}>
          {pessoas.slice(0, unica ? 1 : 6).map((p) => (
            <Link key={p.id} href={`/u/${p.usuario}`} aria-label={`Perfil de ${p.nome}`}><Avatar nome={p.nome} size={unica ? 96 : 56} usuario={p.usuario} perfilId={p.id} /></Link>
          ))}
        </div>
        <h2 className={s.titulo}>{tituloCartao(pessoas)}</h2>
        {!unica ? (
          <p className={s.nomes}>
            {pessoas.map((p, i) => (
              <span key={p.id}>{i > 0 ? ", " : ""}<Link href={`/u/${p.usuario}`}>{p.nome}</Link></span>
            ))}
          </p>
        ) : null}
        <p className={s.convite}>Deixe seu parabéns nos comentários.</p>
        {minha && real ? (
          <Button variant="ghost" loading={pendente} onClick={() => iniciar(async () => { const r = await ocultarCartao(postId); if (r.ok) setOculto(true); })}>
            Ocultar meu cartão
          </Button>
        ) : null}
      </div>
    </div>
  );
}
