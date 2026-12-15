import type { NextConfig } from "next";

// A CSP (com nonce) é montada por requisição em src/proxy.ts. Aqui ficam os demais cabeçalhos de segurança.
const cabecalhosSeguranca = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Até 4 imagens já reduzidas no navegador (~0,9 MB cada). Fica abaixo do teto de ~4,5 MB do corpo na Vercel.
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  async headers() {
    return [
      { source: "/:path*", headers: cabecalhosSeguranca },
      // O token do convite vai na URL: nada de Referer para terceiros nessa rota.
      { source: "/convite/:path*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
    ];
  },
};

export default nextConfig;
