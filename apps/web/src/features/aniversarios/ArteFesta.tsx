import Link from "next/link";
import { Avatar } from "@/components/ui";
import s from "./aniversarios.module.css";

// Arte do cartão (estilo "Festa" da proposta de UI/UX do ticket 69): anéis de fundo, confete e balões. Decoração pura: posições
// fixas, nenhuma informação de pessoa. As cores vêm de tokens (--brand-c1/c2/c3 e --brand-festa-ouro), mapeadas em .celebrate.
const CONFETES = [
  { x: 4, y: 55, r: 25, c: "a" }, { x: 11, y: 16, r: -30, c: "c" }, { x: 18, y: 41, r: 53, c: "b" }, { x: 24, y: 9, r: -18, c: "d" },
  { x: 75, y: 13, r: 27, c: "c" }, { x: 81, y: 46, r: -42, c: "a" }, { x: 88, y: 19, r: 52, c: "d" }, { x: 94, y: 50, r: -28, c: "b" },
] as const;
const BALOES = [
  { lado: "left", pos: 1, giro: -13, c: "a" }, { lado: "left", pos: 10, giro: 9, c: "c" },
  { lado: "right", pos: 10, giro: -9, c: "d" }, { lado: "right", pos: 1, giro: 14, c: "b" },
] as const;

/** Anéis grandes nos cantos (fundo do cartão, só contorno). */
export function ParedeFesta() {
  return (
    <svg className={s.parede} aria-hidden="true" focusable="false" viewBox="0 0 680 320" preserveAspectRatio="none">
      <g fill="none" stroke="currentColor">
        <circle cx="0" cy="320" r="145" /><circle cx="0" cy="320" r="164" /><circle cx="680" cy="0" r="140" /><circle cx="680" cy="0" r="160" />
      </g>
    </svg>
  );
}

/** Oito peças de confete na faixa de cima; caem em cada passada da animação. */
export function ConfeteFesta() {
  return (
    <div className={s.confete} aria-hidden="true">
      {CONFETES.map((c, i) => (
        <i key={i} className={s[`tom_${c.c}`]} style={{ left: `${c.x}%`, ["--y" as string]: `${c.y}px`, ["--r" as string]: `${c.r}deg` }} />
      ))}
    </div>
  );
}

/** Quatro balões (34 × 56) numa faixa reservada de 44 px na base, para nunca cobrirem o texto. Sobem em cada passada. */
export function BaloesFesta() {
  return (
    <div className={s.baloes} aria-hidden="true">
      {BALOES.map((b, i) => (
        <i key={i} className={`${s.balao} ${s[`tom_${b.c}`]}`} style={{ [b.lado]: `${b.pos}%`, ["--giro" as string]: `${b.giro}deg` }} />
      ))}
    </div>
  );
}

export type PessoaRosto = { id: string; usuario: string; nome: string };

/**
 * Rostos com anel colorido: um (96 px), até seis no cartão agrupado (56 px) ou o tamanho maior do resumo do mês (72 px, menor no celular).
 * Cada avatar leva ao perfil (só aparecem pessoas que o banco já autorizou a pessoa a ver).
 */
export function Rostos({ pessoas, variante }: { pessoas: PessoaRosto[]; variante: "cartao" | "resumo" }) {
  const unica = pessoas.length === 1;
  const tamanho = unica ? 96 : variante === "resumo" ? 72 : 56;
  return (
    <div className={`${s.rostos} ${unica ? s.rostoUnico : ""} ${variante === "resumo" ? s.rostosResumo : ""}`}>
      {pessoas.slice(0, 6).map((p) => (
        <Link key={p.id} href={`/u/${p.usuario}`} className={s.anel} aria-label={`Perfil de ${p.nome}`}>
          <Avatar nome={p.nome} size={tamanho} usuario={p.usuario} />
        </Link>
      ))}
    </div>
  );
}
