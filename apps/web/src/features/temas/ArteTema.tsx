import type { CSSProperties } from "react";
import { temaPorId, type NoTema } from "./catalogo";
import estilo from "./temas.module.css";

function transform(n: Extract<NoTema, { k: "g" }>) {
  const t: string[] = [];
  if (n.tx !== undefined) t.push(`translate(${n.tx} ${n.ty ?? 0})`);
  if (n.s !== undefined) t.push(`scale(${n.s})`);
  if (n.r) t.push(`rotate(${n.r[0]} ${n.r[1]} ${n.r[2]})`);
  return t.length ? t.join(" ") : undefined;
}

// Os nós vêm do catálogo gerado (formas SVG, nunca HTML do usuário). As classes tp-* são as da folha temas-post.css.
function Nos({ nos }: { nos: readonly NoTema[] }) {
  return (
    <>
      {nos.map((n, i) => {
        if (n.k === "g") {
          const estilo: CSSProperties | undefined = n.anim ? { animationDelay: `${n.delay ?? 0}ms` } : undefined;
          return <g key={i} transform={transform(n)} className={n.anim ? `tp-${n.anim}` : undefined} style={estilo}><Nos nos={n.c} /></g>;
        }
        if (n.k === "path") return <path key={i} d={n.d} fill={n.fill} stroke={n.stroke} strokeWidth={n.w} strokeLinecap={n.cap as "round" | undefined} strokeDasharray={n.da} opacity={n.o} />;
        if (n.k === "circle") return <circle key={i} cx={n.cx} cy={n.cy} r={n.r} fill={n.fill} stroke={n.stroke} strokeWidth={n.w} opacity={n.o} />;
        if (n.k === "ellipse") return <ellipse key={i} cx={n.cx} cy={n.cy} rx={n.rx} ry={n.ry} fill={n.fill} stroke={n.stroke} strokeWidth={n.w} opacity={n.o} />;
        return <rect key={i} x={n.x} y={n.y} width={n.w} height={n.h} rx={n.rx} fill={n.fill} opacity={n.o} />;
      })}
    </>
  );
}

/** Grafismo atrás do conteúdo (cor do tema, baixa opacidade). Filho direto do cartão: o recorte segue o canto arredondado. */
export function GrafismoTema({ id }: { id: string }) {
  const tema = temaPorId(id);
  if (!tema) return null;
  return (
    <div className={estilo.recorte} aria-hidden="true">
      <div className={estilo.grafismo}>
        <svg className="tp-grafismo" viewBox="0 0 250 124" preserveAspectRatio="none" focusable="false">
          <g opacity={tema.grafismo.o}><Nos nos={tema.grafismo.nos} /></g>
        </svg>
      </div>
    </div>
  );
}

/** Motivo animado no canto superior direito. Só decoração: fora da árvore de acessibilidade e sem capturar toque. */
export function MotivoTema({ id }: { id: string }) {
  const tema = temaPorId(id);
  if (!tema) return null;
  return (
    <div className={estilo.art} aria-hidden="true">
      <div className={`tp-motivo ${estilo.motivo}`}>
        <svg viewBox="0 0 100 100" focusable="false"><Nos nos={tema.motivo} /></svg>
      </div>
    </div>
  );
}

/** Ícone linear do selo (identifica o tema sem repetir a ilustração). */
export function IconeSelo({ id, tamanho = 16 }: { id: string; tamanho?: number }) {
  const tema = temaPorId(id);
  if (!tema) return null;
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width={tamanho} height={tamanho} stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinejoin="round" strokeLinecap="round">
      <path d={tema.selo} />
    </svg>
  );
}
