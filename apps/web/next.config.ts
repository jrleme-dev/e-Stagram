import type { NextConfig } from "next";

// A CSP (com nonce) é montada por requisição em src/proxy.ts. Aqui ficam os demais cabeçalhos de segurança.
const POLITICA_PADRAO = "camera=(), microphone=(), geolocation=(), payment=(), usb=()";
// A câmera só é liberada para a própria origem na tela de captura do Instant; em todas as outras fica desligada.
const POLITICA_CAMERA = "camera=(self), microphone=(), geolocation=(), payment=(), usb=()";

const cabecalhosBase = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Até 4 imagens já reduzidas no navegador (~0,9 MB cada). Fica abaixo do teto de ~4,5 MB do corpo na Vercel.
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  async headers() {
    return [
      // Duas regras que não se sobrepõem (a primeira exclui /instants/novo), para nunca haver dois valores do mesmo cabeçalho.
      { source: "/((?!instants/novo$).*)", headers: [...cabecalhosBase, { key: "Permissions-Policy", value: POLITICA_PADRAO }] },
      { source: "/instants/novo", headers: [...cabecalhosBase, { key: "Permissions-Policy", value: POLITICA_CAMERA }] },
      // O token do convite vai na URL: nada de Referer para terceiros nessa rota.
      { source: "/convite/:path*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
    ];
  },
};

export default nextConfig;
