// Gera, a partir de temas-post.json e arte-temas-post.mjs (fontes únicas), o que web e Android consomem dos temas de post
// (ticket 68): temas-post.generated.ts e temas-post.css. O Kotlin entra na fatia 68d. Chamado por build.mjs.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { motivo, grafismo, ICONES_SELO, ANIMACOES } from "./arte-temas-post.mjs";

const aqui = dirname(fileURLToPath(import.meta.url));
export const catalogo = JSON.parse(readFileSync(join(aqui, "..", "temas-post.json"), "utf8"));

export function temasCompletos() {
  return catalogo.temas.map((t) => {
    const g = grafismo(t.id);
    return { id: t.id, nome: t.nome, cor: t.cor, selo: ICONES_SELO[t.id], motivo: motivo(t.id), grafismo: { o: g.o, nos: g.nos } };
  });
}

// Movimento de cada animação do motivo (protótipo e-Stagram_Temas_de_Post, 28/12/2026): dois ciclos e para.
const KEYFRAMES = `@keyframes tp-erguer { 50% { transform: translateY(-10px) rotate(-7deg); } }
@keyframes tp-correr { 35% { transform: translate(6px, -5px) rotate(-10deg); } 75% { transform: translate(-4px, 2px); } }
@keyframes tp-nadar { 50% { transform: translate(7px, -3px); } }
@keyframes tp-vapor { 0% { opacity: 0; transform: translateY(6px); } 30% { opacity: 1; } 100% { opacity: 0; transform: translate(-4px, -12px); } }
@keyframes tp-queda { 0% { opacity: 0; transform: translateY(-6px); } 30% { opacity: 1; } 100% { opacity: 0; transform: translateY(42px) rotate(180deg); } }
@keyframes tp-quique { 50% { transform: translateY(-16px) rotate(35deg); } }
@keyframes tp-flutua { 50% { transform: translateY(-7px) rotate(6deg); } }
@keyframes tp-voo { 50% { transform: translate(10px, -8px) rotate(-6deg); } }
@keyframes tp-pulso { 35% { transform: scale(1.09) translateY(-6px); } 65% { transform: scale(0.97); } }
@keyframes tp-traco { from { stroke-dashoffset: 46; } }`;

export function cssTemasPost() {
  const ids = catalogo.temas.map((t) => t.id);
  const cores = catalogo.temas.map((t) => `[data-tema-post="${t.id}"] { --tp-l: ${t.cor.light}; --tp-d: ${t.cor.dark}; }`).join("\n");
  const alvo = '[data-tema-post][data-anima="1"]';
  return `/* GERADO por scripts/build.mjs (temas-post.json e arte-temas-post.mjs). Não edite. */
/* Cor do tema: claro por padrão, escuro como os tokens (data-theme ou preferência do sistema). */
${cores}
[data-tema-post] { --tp: var(--tp-l); }
:root[data-theme="dark"] [data-tema-post] { --tp: var(--tp-d); }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) [data-tema-post] { --tp: var(--tp-d); } }

/* Animação: só com data-anima="1" (posto quando o cartão aparece na tela), dois ciclos e para. Sem animação com "Remover animações"
   (:root[data-quieto], em festivos-efeitos.css) nem com movimento reduzido (globals.css). */
${KEYFRAMES}
${alvo} .tp-motivo g[class] { transform-box: fill-box; transform-origin: center; animation: tp-flutua 1.8s ease-in-out 2; }
${alvo} .tp-motivo g.tp-erguer { animation-name: tp-erguer; }
${alvo} .tp-motivo g.tp-subir { animation-name: tp-vapor; }
${alvo} .tp-motivo g.tp-cair { animation-name: tp-queda; }
${alvo} .tp-motivo g.tp-quicar { animation: tp-quique 1s ease-in-out 2; }
${alvo} .tp-motivo g.tp-cruzar { animation: tp-voo 2.15s ease-in-out 2; }
${alvo} .tp-motivo g.tp-ondular { animation-name: tp-nadar; }
${alvo}[data-tema-post="corrida"] .tp-motivo svg { animation: tp-correr 1.3s ease-in-out 2; }
${alvo}[data-tema-post="musica"] .tp-motivo g { animation: tp-pulso 1.2s ease-in-out 2; }
${alvo} .tp-grafismo path { animation: tp-traco 2s ease-out 2; }
`;
}

export function tsTemasPost() {
  const temas = temasCompletos();
  return `// GERADO por scripts/build.mjs (temas-post.json e arte-temas-post.mjs). Não edite.
export type NoTema =
  | { k: "g"; tx?: number; ty?: number; s?: number; r?: [number, number, number]; anim?: "${ANIMACOES.join('" | "')}"; delay?: number; c: NoTema[] }
  | { k: "path"; d: string; fill?: string; stroke?: string; w?: number; cap?: string; da?: string; o?: number }
  | { k: "circle"; cx: number; cy: number; r: number; fill?: string; stroke?: string; w?: number; o?: number }
  | { k: "ellipse"; cx: number; cy: number; rx: number; ry: number; fill?: string; stroke?: string; w?: number; o?: number }
  | { k: "rect"; x: number; y: number; w: number; h: number; rx: number; fill?: string; o?: number };

export type TemaPost = {
  id: string;
  nome: string;
  cor: { light: string; dark: string };
  /** Caminho do ícone linear do selo (viewBox 0 0 24 24, traço 1,8). */
  selo: string;
  /** Ilustração animada (viewBox 0 0 100 100). */
  motivo: NoTema[];
  /** Grafismo atrás do motivo (viewBox 0 0 250 124, currentColor); o = opacidade do conjunto. */
  grafismo: { o: number; nos: NoTema[] };
};

export const TETO_TEMA_POST = ${JSON.stringify(catalogo.teto)} as const;
export const TEMAS_POST: readonly TemaPost[] = ${JSON.stringify(temas)};
export const IDS_TEMAS_POST: readonly string[] = ${JSON.stringify(temas.map((t) => t.id))};
`;
}

// Kotlin (68d): mesma árvore de nós, com tracejado como lista de floats. Cores em "#rrggbb"; o desenho está em ui/ArteTema.kt.
const ktStr = (v) => (v === undefined || v === null ? "null" : JSON.stringify(v).replace(/\$/g, "\\$"));
const ktF = (v) => (v === undefined ? "null" : `${Number.isInteger(v) ? v.toFixed(1) : v}f`);
const ktN = (v) => `${Number.isInteger(v) ? v.toFixed(1) : v}f`;
function ktNo(n) {
  if (n.k === "g") {
    return `NoTema.Grupo(tx = ${ktF(n.tx)}, ty = ${ktF(n.ty)}, s = ${ktF(n.s)}, r = ${n.r ? `Triple(${n.r.map(ktN).join(", ")})` : "null"}, anim = ${ktStr(n.anim)}, delay = ${n.delay ?? 0}, c = listOf(${n.c.map(ktNo).join(", ")}))`;
  }
  const da = n.da ? `listOf(${n.da.split(/\s+/).map((x) => ktN(Number(x))).join(", ")})` : "null";
  if (n.k === "path") return `NoTema.Caminho(d = ${ktStr(n.d)}, fill = ${ktStr(n.fill)}, stroke = ${ktStr(n.stroke)}, w = ${ktF(n.w)}, cap = ${ktStr(n.cap)}, da = ${da}, o = ${ktF(n.o)})`;
  if (n.k === "circle") return `NoTema.Circulo(cx = ${ktN(n.cx)}, cy = ${ktN(n.cy)}, r = ${ktN(n.r)}, fill = ${ktStr(n.fill)}, stroke = ${ktStr(n.stroke)}, w = ${ktF(n.w)}, o = ${ktF(n.o)})`;
  if (n.k === "ellipse") return `NoTema.Elipse(cx = ${ktN(n.cx)}, cy = ${ktN(n.cy)}, rx = ${ktN(n.rx)}, ry = ${ktN(n.ry)}, fill = ${ktStr(n.fill)}, stroke = ${ktStr(n.stroke)}, w = ${ktF(n.w)}, o = ${ktF(n.o)})`;
  return `NoTema.Retangulo(x = ${ktN(n.x)}, y = ${ktN(n.y)}, w = ${ktN(n.w)}, h = ${ktN(n.h)}, rx = ${ktN(n.rx)}, fill = ${ktStr(n.fill)}, o = ${ktF(n.o)})`;
}

export function ktTemasPost() {
  const temas = temasCompletos();
  return `// GERADO por scripts/build.mjs (temas-post.json e arte-temas-post.mjs). Não edite.
package br.com.jrlemedev.estagram.design

/** Cores em "#rrggbb"; o desenho (ui/ArteTema.kt) converte. Motivo: viewBox 0 0 100 100; grafismo: 0 0 250 124 (cor do tema). */
sealed interface NoTema {
    data class Grupo(val tx: Float?, val ty: Float?, val s: Float?, val r: Triple<Float, Float, Float>?, val anim: String?, val delay: Int, val c: List<NoTema>) : NoTema
    data class Caminho(val d: String, val fill: String?, val stroke: String?, val w: Float?, val cap: String?, val da: List<Float>?, val o: Float?) : NoTema
    data class Circulo(val cx: Float, val cy: Float, val r: Float, val fill: String?, val stroke: String?, val w: Float?, val o: Float?) : NoTema
    data class Elipse(val cx: Float, val cy: Float, val rx: Float, val ry: Float, val fill: String?, val stroke: String?, val w: Float?, val o: Float?) : NoTema
    data class Retangulo(val x: Float, val y: Float, val w: Float, val h: Float, val rx: Float, val fill: String?, val o: Float?) : NoTema
}

/** [selo]: caminho do ícone linear (viewBox 0 0 24 24, traço 1,8). */
class TemaPostArte(
    val id: String, val nome: String, val corClaro: String, val corEscuro: String, val selo: String,
    val motivo: List<NoTema>, val grafismoOpacidade: Float, val grafismo: List<NoTema>,
)

object EstagramTemasPost {
    const val APLICACOES = ${catalogo.teto.aplicacoes}
    const val HORAS = ${catalogo.teto.horas}

    val todos: List<TemaPostArte> = listOf(
${temas.map((x) => `        TemaPostArte(${ktStr(x.id)}, ${ktStr(x.nome)}, ${ktStr(x.cor.light)}, ${ktStr(x.cor.dark)}, ${ktStr(x.selo)},\n            motivo = listOf(${x.motivo.map(ktNo).join(", ")}),\n            grafismoOpacidade = ${ktN(x.grafismo.o)}, grafismo = listOf(${x.grafismo.nos.map(ktNo).join(", ")})),`).join("\n")}
    )

    /** Tema do id; desconhecido ou nulo = sem tema (o post aparece normal). */
    fun porId(id: String?): TemaPostArte? = if (id == null) null else todos.firstOrNull { it.id == id }
}
`;
}

export function gerarTemasPost(saida) {
  writeFileSync(join(saida, "temas-post.css"), cssTemasPost());
  writeFileSync(join(saida, "temas-post.generated.ts"), tsTemasPost());
  writeFileSync(join(saida, "TemasPost.kt"), ktTemasPost());
  console.log("tokens: temas de post gerados (CSS, TypeScript e Kotlin)");
}
