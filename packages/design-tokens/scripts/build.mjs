import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { tokens as t, validar, cssVar, kotlinNome } from "./lib.mjs";

validar();
const saida = join(dirname(fileURLToPath(import.meta.url)), "..", "dist");
mkdirSync(saida, { recursive: true });

const px = (n) => `${n}px`;
const rem = (n) => `${n / 16}rem`;

function bloco(tema) {
  const linhas = [];
  for (const [nome, v] of Object.entries(t.color)) {
    linhas.push(`  ${cssVar(nome)}: ${v[tema]};`);
  }
  for (const [nome, v] of Object.entries(t.elevation)) {
    linhas.push(`  --elevation-${nome}: ${v[tema]};`);
  }
  const brilhos = t.backdrop[tema].map(([pos, cor]) => `radial-gradient(ellipse 65% 60% at ${pos}, ${cor} 0%, transparent 100%)`);
  linhas.push(`  --bg-backdrop: ${brilhos.join(", ")};`);
  linhas.push(`  --scrim: ${t.scrim[tema]};`);
  linhas.push(`  --border-gradient: linear-gradient(135deg, ${t.borderGradient[tema].join(", ")});`);
  linhas.push(`  color-scheme: ${tema};`);
  return linhas.join("\n");
}

const comuns = [];
comuns.push(`  --brand-gradient: linear-gradient(135deg, ${t.brand.gradient.join(", ")});`);
comuns.push(`  --font-family: ${t.font.family};`);
for (const [nome, v] of Object.entries(t.font.scale)) {
  const n = nome.replace(/\./g, "-");
  comuns.push(`  --text-${n}-size: ${rem(v.size)};`);
  comuns.push(`  --text-${n}-line: ${rem(v.line)};`);
  comuns.push(`  --text-${n}-weight: ${v.weight};`);
}
t.space.forEach((v, i) => comuns.push(`  --space-${i + 1}: ${px(v)};`));
for (const [nome, v] of Object.entries(t.radius)) comuns.push(`  --radius-${nome}: ${px(v)};`);
comuns.push(`  --target-size: ${px(t.target.web)};`);
for (const [nome, v] of Object.entries(t.motion)) comuns.push(`  --motion-${nome}: ${v}ms;`);
comuns.push(`  --ease: cubic-bezier(0.2, 0.8, 0.2, 1);`);

const css = `/* GERADO por scripts/build.mjs a partir de tokens.json. Não edite. */
:root {
${comuns.join("\n")}
}

:root,
:root[data-theme="light"] {
${bloco("light")}
}

:root[data-theme="dark"] {
${bloco("dark")}
}

@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
${bloco("dark").replace(/^/gm, "  ")}
  }
}

@media (prefers-reduced-motion: reduce) {
  :root {
    --motion-fast: 0ms;
    --motion-base: 0ms;
    --motion-slow: 0ms;
  }
}
`;
writeFileSync(join(saida, "tokens.css"), css);

const argb = (hex) => `Color(0xFF${hex.slice(1)})`;
function kotlinTema(tema) {
  return Object.entries(t.color)
    .map(([nome, v]) => `    val ${kotlinNome(nome)} = ${argb(v[tema])}`)
    .join("\n");
}
const kt = `// GERADO por scripts/build.mjs a partir de tokens.json. Não edite.
package br.com.jrlemedev.estagram.design

import androidx.compose.ui.graphics.Color

object EstagramLightColors {
${kotlinTema("light")}
}

object EstagramDarkColors {
${kotlinTema("dark")}
}

object EstagramSpacing {
${t.space.map((v, i) => `    val s${i + 1} = ${v}`).join("\n")}
}

object EstagramRadius {
${Object.entries(t.radius).map(([k, v]) => `    val ${k} = ${v}`).join("\n")}
}

object EstagramBrand {
    val gradient = listOf(${t.brand.gradient.map(argb).join(", ")})
    val borderGradientLight = listOf(${t.borderGradient.light.map(argb).join(", ")})
    val borderGradientDark = listOf(${t.borderGradient.dark.map(argb).join(", ")})
    const val targetDp = ${t.target.android}
}
`;
writeFileSync(join(saida, "Tokens.kt"), kt);
console.log("tokens: dist/tokens.css e dist/Tokens.kt gerados");
