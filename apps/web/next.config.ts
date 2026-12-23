import type { NextConfig } from "next";

// A CSP (com nonce) é montada por requisição em src/proxy.ts. Aqui ficam os demais cabeçalhos de segurança.
const POLITICA_PADRAO = "camera=(), microphone=(), geolocation=(), payment=(), usb=()";
// A câmera só é liberada para a própria origem na tela de captura do Instant; em todas as outras fica desligada.
// O microfone só é liberado (para a própria origem) na tela do post, onde se grava o som da figurinha.
const POLITICA_MICROFONE = "camera=(), microphone=(self), geolocation=(), payment=(), usb=()";
const POLITICA_CAMERA = "camera=(self), microphone=(), geolocation=(), payment=(), usb=()";

const cabecalhosBase = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

// O painel da prévia dos temas festivos (51e) roda dentro de iframes da própria página; só existe com a prévia ligada.
const PREVIA_LIGADA = process.env.NODE_ENV === "development" || process.env.PREVIEW_UI === "1";
const PAINEL_PREVIA = "temas-previa/painel$";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Os temas festivos importam TypeScript gerado pelo pacote de tokens (workspace).
  transpilePackages: ["@e-stagram/design-tokens"],
  // Até 4 imagens já reduzidas no navegador (~0,9 MB cada). Fica abaixo do teto de ~4,5 MB do corpo na Vercel.
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  async headers() {
    return [
      // Duas regras que não se sobrepõem (a primeira exclui /instants/novo), para nunca haver dois valores do mesmo cabeçalho.
      { source: `/((?!instants/novo$|post/[^/]+$${PREVIA_LIGADA ? `|${PAINEL_PREVIA}` : ""}).*)`, headers: [...cabecalhosBase, { key: "Permissions-Policy", value: POLITICA_PADRAO }] },
      ...(PREVIA_LIGADA ? [{ source: "/temas-previa/painel", headers: [...cabecalhosBase.map((h) => (h.key === "X-Frame-Options" ? { key: h.key, value: "SAMEORIGIN" } : h)), { key: "Permissions-Policy", value: POLITICA_PADRAO }] }] : []),
      { source: "/instants/novo", headers: [...cabecalhosBase, { key: "Permissions-Policy", value: POLITICA_CAMERA }] },
      { source: "/post/:id", headers: [...cabecalhosBase, { key: "Permissions-Policy", value: POLITICA_MICROFONE }] },
      // O token do convite vai na URL: nada de Referer para terceiros nessa rota.
      { source: "/convite/:path*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
    ];
  },
};

export default nextConfig;
