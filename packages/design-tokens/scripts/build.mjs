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

// ---------------------------------------------------------------------------
// Temas festivos (ticket 51): CSS por data-festivo, Kotlin, TypeScript e tabela de conferência das datas.
// ---------------------------------------------------------------------------
import { festivos, casos } from "./calendario.mjs";

const NOMES_CSS = {
  "bg.canvas": "--bg-canvas", "bg.raised": "--bg-raised", "selection": "--selection",
  "action.link": "--action-link", "focus.ring": "--focus-ring", "accent.destaque": "--accent-destaque",
};
function declaracoes(pal, tema) {
  const p = pal[tema];
  const linhas = Object.entries(NOMES_CSS).map(([k, v]) => `    ${v}: ${p[k]};`);
  linhas.push(`    --brand-gradient: linear-gradient(135deg, ${p["brand.gradient"].join(", ")});`);
  linhas.push(`    --border-gradient: linear-gradient(135deg, ${p.borderGradient.join(", ")});`);
  return linhas.join("\n");
}
let fcss = "/* GERADO por scripts/build.mjs a partir de festivos.json. Não edite. Carregar DEPOIS de tokens.css. */\n";
for (const [id, pal] of Object.entries(festivos.paletas)) {
  const sel = `:root[data-festivo="${id}"]`;
  fcss += `\n${sel}:not([data-theme="dark"]) {\n${declaracoes(pal, "light")}\n}\n`;
  fcss += `\n@media (prefers-color-scheme: dark) {\n  ${sel}:not([data-theme="light"]) {\n${declaracoes(pal, "dark").replace(/^/gm, "  ")}\n  }\n}\n`;
  fcss += `\n${sel}[data-theme="dark"] {\n${declaracoes(pal, "dark")}\n}\n`;
}
writeFileSync(join(saida, "festivos.css"), fcss);

const argbF = (hex) => `Color(0xFF${hex.slice(1)})`;
const ktStr = (s) => (s == null ? "null" : JSON.stringify(s).replace(/\$/g, "\\$"));
function ktPaleta(p) {
  return `PaletaFestiva(bgCanvas = ${argbF(p["bg.canvas"])}, bgRaised = ${argbF(p["bg.raised"])}, selection = ${argbF(p.selection)}, ` +
    `actionLink = ${argbF(p["action.link"])}, focusRing = ${argbF(p["focus.ring"])}, accentDestaque = ${argbF(p["accent.destaque"])}, ` +
    `marca = listOf(${p["brand.gradient"].map(argbF).join(", ")}), bordaDegrade = listOf(${p.borderGradient.map(argbF).join(", ")}))`;
}
function ktRegra(r) {
  if (r.tipo === "fixa") return `RegraFestiva.Fixa("${r.inicio}", "${r.fim}")`;
  if (r.tipo === "pascoa") return `RegraFestiva.Pascoa(${r.antes}, ${r.depois})`;
  return `RegraFestiva.Enesimo(${r.mes}, ${r.diaSemana}, ${r.n}, ${r.antes}, ${r.depois})`;
}
const ktFestivos = `// GERADO por scripts/build.mjs a partir de festivos.json. Não edite.
package br.com.jrlemedev.estagram.design

import androidx.compose.ui.graphics.Color

/** Só o que um tema festivo pode trocar. Botão primário, erro, sucesso e texto nunca mudam. */
class PaletaFestiva(
    val bgCanvas: Color, val bgRaised: Color, val selection: Color,
    val actionLink: Color, val focusRing: Color, val accentDestaque: Color,
    val marca: List<Color>, val bordaDegrade: List<Color>,
)

sealed interface RegraFestiva {
    /** Datas fixas "MM-DD" (fim < início = vira o ano). */
    data class Fixa(val inicio: String, val fim: String) : RegraFestiva
    /** Domingo de Páscoa menos [antes] dias até mais [depois] dias. */
    data class Pascoa(val antes: Int, val depois: Int) : RegraFestiva
    /** [n]-ésimo [diaSemana] (0 = domingo) do [mes], menos [antes] até mais [depois] dias. */
    data class Enesimo(val mes: Int, val diaSemana: Int, val n: Int, val antes: Int, val depois: Int) : RegraFestiva
}

class DataFestiva(
    val id: String, val nome: String, val saudacao: String?, val emoji: String, val banner: Boolean, val regra: RegraFestiva,
    val claro: PaletaFestiva, val escuro: PaletaFestiva,
)

object EstagramFestivos {
    val datas: List<DataFestiva> = listOf(
${festivos.datas.map((d) => `        DataFestiva(${ktStr(d.id)}, ${ktStr(d.nome)}, ${ktStr(d.saudacao)}, ${ktStr(d.emoji)}, ${d.banner}, ${ktRegra(d.regra)},\n            claro = ${ktPaleta(festivos.paletas[d.id].light)},\n            escuro = ${ktPaleta(festivos.paletas[d.id].dark)}),`).join("\n")}
    )
}
`;
writeFileSync(join(saida, "Festivos.kt"), ktFestivos);

const tsFestivos = `// GERADO por scripts/build.mjs a partir de festivos.json. Não edite.
export type RegraFestiva =
  | { tipo: "fixa"; inicio: string; fim: string }
  | { tipo: "pascoa"; antes: number; depois: number }
  | { tipo: "enesimo"; mes: number; diaSemana: number; n: number; antes: number; depois: number };

export type DataFestiva = {
  id: string; nome: string; saudacao: string | null; emoji: string; banner: boolean; regra: RegraFestiva;
};

export const DATAS_FESTIVAS: readonly DataFestiva[] = ${JSON.stringify(festivos.datas, null, 2)};

export const IDS_FESTIVOS: readonly string[] = ${JSON.stringify(festivos.datas.map((d) => d.id))};
`;
writeFileSync(join(saida, "festivos.generated.ts"), tsFestivos);
writeFileSync(join(saida, "festivos-casos.json"), JSON.stringify(casos(2026, 2035), null, 1) + "\n");
console.log("tokens: festivos.css, Festivos.kt, festivos.generated.ts e festivos-casos.json gerados");
