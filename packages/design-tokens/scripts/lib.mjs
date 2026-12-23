import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const aqui = dirname(fileURLToPath(import.meta.url));
export const tokens = JSON.parse(
  readFileSync(join(aqui, "..", "tokens.json"), "utf8"),
);

const HEX = /^#[0-9A-F]{6}$/;

export function validar(t = tokens) {
  for (const [nome, v] of Object.entries(t.color)) {
    for (const tema of ["light", "dark"]) {
      if (!HEX.test(v[tema])) {
        throw new Error(`Token ${nome}.${tema} inválido: ${v[tema]}`);
      }
    }
  }
}

export const cssVar = (nome) => `--${nome.replace(/\./g, "-")}`;
export const kotlinNome = (nome) =>
  nome.split(".").map((p, i) => (i ? p[0].toUpperCase() + p.slice(1) : p)).join("");

function canal(c) {
  const v = c / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}
export function luminancia(hex) {
  const n = parseInt(hex.slice(1), 16);
  return (
    0.2126 * canal((n >> 16) & 255) +
    0.7152 * canal((n >> 8) & 255) +
    0.0722 * canal(n & 255)
  );
}
export function contraste(a, b) {
  const [x, y] = [luminancia(a), luminancia(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

// --- Temas festivos (ticket 51) ---
function hex2rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
/** [matiz 0-360, saturação 0-1, luminosidade 0-1] */
export function hsl(hex) {
  const [r, g, b] = hex2rgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const l = (max + min) / 2;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return [h, s, l];
}
