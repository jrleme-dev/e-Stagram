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
