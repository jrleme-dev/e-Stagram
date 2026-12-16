// Gera os ícones PNG do app a partir da marca (mesmo desenho de src/components/ui/Logo.tsx, sobre o fundo escuro).
// Uso: node scripts/gerar-icones.mjs   (os PNGs são versionados; rode de novo só se a marca mudar)
import sharp from "sharp";
import { mkdir, writeFile } from "node:fs/promises";

const FUNDO = "#0D101C";

// escala: fração do lado ocupada pela marca (maskable usa a zona segura de ~80%).
function svg(lado, escala) {
  const m = (lado * escala) / 64;
  const desloc = (lado - 64 * m) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${lado}" height="${lado}" viewBox="0 0 ${lado} ${lado}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#06B6D4"/><stop offset="0.5" stop-color="#7C3AED"/><stop offset="1" stop-color="#D946EF"/></linearGradient></defs>
  <rect width="${lado}" height="${lado}" fill="${FUNDO}"/>
  <g transform="translate(${desloc} ${desloc}) scale(${m})">
    <path d="M22 6h20a16 16 0 0 1 16 16v14a16 16 0 0 1-16 16H34l-6 7-4-7h-2A16 16 0 0 1 6 36V22A16 16 0 0 1 22 6Z" fill="none" stroke="url(#g)" stroke-width="6" stroke-linejoin="round"/>
    <circle cx="21" cy="24" r="4" fill="#8B8CF0"/><circle cx="43" cy="24" r="4" fill="#8B8CF0"/>
    <path d="M14 38a7 7 0 0 1 7-7 7 7 0 0 1 3 .7v6.3h-10Z" fill="#8B8CF0"/>
    <path d="M50 38a7 7 0 0 0-7-7 7 7 0 0 0-3 .7v6.3h10Z" fill="#8B8CF0"/>
    <circle cx="32" cy="21" r="5" fill="#F2F4FF"/><path d="M23 39a9 9 0 0 1 18 0v1H23v-1Z" fill="#F2F4FF"/>
    <circle cx="50" cy="12" r="8" fill="${FUNDO}"/><circle cx="50" cy="12" r="5.5" fill="#D946EF"/>
  </g></svg>`;
}

const saidas = [
  ["public/icons/icon-192.png", 192, 0.82],
  ["public/icons/icon-512.png", 512, 0.82],
  ["public/icons/maskable-512.png", 512, 0.62],
  ["src/app/apple-icon.png", 180, 0.78],
];
await mkdir("public/icons", { recursive: true });
for (const [arquivo, lado, escala] of saidas) {
  await writeFile(arquivo, await sharp(Buffer.from(svg(lado, escala))).png({ compressionLevel: 9 }).toBuffer());
  console.log("gerado", arquivo);
}
