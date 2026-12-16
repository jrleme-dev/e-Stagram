import type { MetadataRoute } from "next";

// Rota pública /manifest.webmanifest. Cores do tema escuro da marca; o tema do app segue o aparelho dentro dele.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "e-Stagram",
    short_name: "e-Stagram",
    description: "Rede social fechada, só por convite.",
    lang: "pt-BR",
    start_url: "/feed",
    scope: "/",
    id: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0D101C",
    theme_color: "#0D101C",
    categories: ["social"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
