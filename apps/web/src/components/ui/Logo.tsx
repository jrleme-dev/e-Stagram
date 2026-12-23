// Logotipo em vetor, redesenhado a partir de docs/design/logo-conceito.png: balão de conversa com moldura em
// gradiente ciano-violeta-magenta, grupo de pessoas e ponto de notificação. A versão final do arquivo de marca
// (e variantes monocromáticas) ainda depende da aprovação do dono.
import { useId } from "react";

export function LogoMarca({ size = 32 }: { size?: number }) {
  const g = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={g} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: "var(--brand-c1, #06B6D4)" }} />
          <stop offset="0.5" style={{ stopColor: "var(--brand-c2, #7C3AED)" }} />
          <stop offset="1" style={{ stopColor: "var(--brand-c3, #D946EF)" }} />
        </linearGradient>
      </defs>
      {/* moldura do balão com cauda */}
      <path
        d="M22 6h20a16 16 0 0 1 16 16v14a16 16 0 0 1-16 16H34l-6 7-4-7h-2A16 16 0 0 1 6 36V22A16 16 0 0 1 22 6Z"
        fill="none"
        stroke={`url(#${g})`}
        strokeWidth="6"
        strokeLinejoin="round"
      />
      {/* pessoas: laterais em lilás, central em destaque */}
      <g style={{ color: "var(--text-primary)" }}>
        <circle cx="21" cy="24" r="4" fill="#8B8CF0" />
        <circle cx="43" cy="24" r="4" fill="#8B8CF0" />
        <path d="M14 38a7 7 0 0 1 7-7 7 7 0 0 1 3 .7v6.3h-10Z" fill="#8B8CF0" />
        <path d="M50 38a7 7 0 0 0-7-7 7 7 0 0 0-3 .7v6.3h10Z" fill="#8B8CF0" />
        <circle cx="32" cy="21" r="5" fill="currentColor" />
        <path d="M23 39a9 9 0 0 1 18 0v1H23v-1Z" fill="currentColor" />
      </g>
      {/* ponto de notificação com recorte */}
      <circle cx="50" cy="12" r="8" fill="var(--bg-surface)" />
      <circle cx="50" cy="12" r="5.5" style={{ fill: "var(--brand-c3, #D946EF)" }} />
    </svg>
  );
}

export function Logo({ size = 32 }: { size?: number }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 10, fontWeight: 800, fontSize: size * 0.7, letterSpacing: "-0.01em" }}>
      <LogoMarca size={size} />
      <span data-logo-texto style={{ whiteSpace: "nowrap" }}>
        <span style={{ color: "var(--action-link)" }}>e</span>-Stagram
      </span>
      {/* Ornamento da data festiva (só aparece com <html data-festivo>; decorativo). */}
      <span className="ornamento-festivo" aria-hidden="true" />
    </span>
  );
}
