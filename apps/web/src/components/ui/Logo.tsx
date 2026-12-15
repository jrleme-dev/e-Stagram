// Logotipo provisório em vetor (spec §3): "e" branco em quadrado arredondado com gradiente ciano-violeta-magenta.
// Nome de trabalho; a marca definitiva ainda será decidida.
import { useId } from "react";

export function LogoMarca({ size = 32 }: { size?: number }) {
  const g = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={g} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#06B6D4" />
          <stop offset="0.5" stopColor="#7C3AED" />
          <stop offset="1" stopColor="#D946EF" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill={`url(#${g})`} />
      <path
        d="M44 36H22.5c.4 5.5 4.5 9 10.2 9 3.6 0 6.6-1.3 9.1-3.8M22.5 28c1.2-5 5.2-8.5 10.2-8.5C38.5 19.5 43 23.8 43 30c0 2-.4 3.6-1 5.2"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Logo({ size = 32 }: { size?: number }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 10, fontWeight: 700, fontSize: size * 0.75 }}>
      <LogoMarca size={size} />
      <span>e-Stagram</span>
    </span>
  );
}
