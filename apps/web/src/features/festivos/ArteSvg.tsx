import type { CSSProperties } from "react";
import { ARTES, type NoArte } from "@e-stagram/design-tokens/festivos-arte.generated";
import s from "./festivos.module.css";

function transform(n: Extract<NoArte, { k: "g" }>) {
  const t: string[] = [];
  if (n.tx !== undefined) t.push(`translate(${n.tx} ${n.ty ?? 0})`);
  if (n.s !== undefined) t.push(`scale(${n.s})`);
  if (n.r) t.push(`rotate(${n.r[0]} ${n.r[1]} ${n.r[2]})`);
  return t.length ? t.join(" ") : undefined;
}

function Nos({ nos }: { nos: NoArte[] }) {
  return (
    <>
      {nos.map((n, i) => {
        if (n.k === "g") {
          const estilo: CSSProperties | undefined = n.anim ? { animationDelay: `${n.delay ?? 0}ms` } : undefined;
          return <g key={i} transform={transform(n)} className={n.anim ? s[n.anim] : undefined} style={estilo}><Nos nos={n.c} /></g>;
        }
        if (n.k === "path") return <path key={i} d={n.d} fill={n.fill} stroke={n.stroke} strokeWidth={n.w} strokeLinecap={n.cap as "round" | undefined} opacity={n.o} />;
        if (n.k === "circle") return <circle key={i} cx={n.cx} cy={n.cy} r={n.r} fill={n.fill} stroke={n.stroke} strokeWidth={n.w} opacity={n.o} />;
        if (n.k === "ellipse") return <ellipse key={i} cx={n.cx} cy={n.cy} rx={n.rx} ry={n.ry} fill={n.fill} />;
        return <rect key={i} x={n.x} y={n.y} width={n.w} height={n.h} rx={n.rx} fill={n.fill} />;
      })}
    </>
  );
}

/** Ilustração decorativa da faixa (fora da árvore de acessibilidade). */
export function IlustracaoFaixa({ paleta }: { paleta: string }) {
  const nos = ARTES[paleta]?.faixa;
  if (!nos) return null;
  return (
    <svg className={s.arte} aria-hidden="true" focusable="false" viewBox="0 0 360 200" preserveAspectRatio="xMidYMid meet"><Nos nos={nos} /></svg>
  );
}
