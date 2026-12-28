import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { tokens as t, contraste } from "./lib.mjs";
import { motivo, grafismo, ICONES_SELO, ANIMACOES } from "./arte-temas-post.mjs";
import { cssTemasPost, tsTemasPost, temasCompletos } from "./temas-post-gerar.mjs";

const aqui = dirname(fileURLToPath(import.meta.url));
const cat = JSON.parse(readFileSync(join(aqui, "..", "temas-post.json"), "utf8"));
const IDS = ["academia", "corrida", "natacao", "churrasco", "carnaval", "futebol", "aniversario", "viagem", "cafe", "musica"];

const mix = (a, b, pa) => {
  const n = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [n(a), n(b)];
  return "#" + x.map((v, i) => Math.round(v * pa + y[i] * (1 - pa)).toString(16).padStart(2, "0")).join("");
};

test("catálogo tem exatamente os 10 temas aprovados, ids únicos e nomes não vazios", () => {
  assert.deepEqual(cat.temas.map((x) => x.id), IDS);
  assert.equal(new Set(cat.temas.map((x) => x.id)).size, 10);
  for (const x of cat.temas) {
    assert.match(x.id, /^[a-z]{3,20}$/);
    assert.ok(x.nome.length >= 3 && x.nome.length <= 20, x.id);
    for (const m of ["light", "dark"]) assert.match(x.cor[m], /^#[0-9A-F]{6}$/, `${x.id}.${m}`);
  }
  assert.deepEqual(cat.teto, { aplicacoes: 3, horas: 24, simultaneas: 2 });
});

test("o selo (cor do tema sobre 4% do tema no fundo do cartão, como no protótipo) tem contraste de texto >= 4.5", () => {
  for (const m of ["light", "dark"]) {
    const surface = t.color["bg.surface"][m];
    for (const x of cat.temas) {
      const fundo = mix(x.cor[m], surface, 0.04);
      assert.ok(contraste(x.cor[m], fundo) >= 4.5, `${x.id} ${m}: ${contraste(x.cor[m], fundo).toFixed(2)}`);
    }
  }
});

test("a moldura do tema tem contraste de componente >= 3 contra o fundo da tela", () => {
  for (const m of ["light", "dark"]) {
    for (const x of cat.temas) {
      assert.ok(contraste(x.cor[m], t.color["bg.canvas"][m]) >= 3, `${x.id} ${m}`);
    }
  }
});

test("o texto do cartão mantém contraste >= 4.5 sobre o fundo tingido a 6% com a cor do tema", () => {
  for (const m of ["light", "dark"]) {
    const surface = t.color["bg.surface"][m];
    for (const x of cat.temas) {
      const fundo = mix(x.cor[m], surface, 0.06);
      for (const tk of ["text.primary", "text.secondary", "text.muted"]) {
        assert.ok(contraste(t.color[tk][m], fundo) >= 4.5, `${x.id} ${tk} ${m}: ${contraste(t.color[tk][m], fundo).toFixed(2)}`);
      }
    }
  }
});

test("cada tema tem arte, só com animações permitidas, nós válidos e sem animação em tudo", () => {
  const ks = new Set(["g", "path", "circle", "ellipse", "rect"]);
  const visita = (nos, achados) => {
    for (const n of nos) {
      assert.ok(ks.has(n.k), `nó ${n.k}`);
      if (n.k === "g") {
        if (n.anim) { assert.ok(ANIMACOES.includes(n.anim), n.anim); achados.anim++; }
        visita(n.c, achados);
      } else achados.formas++;
    }
  };
  for (const id of IDS) {
    const a = { anim: 0, formas: 0 };
    visita(motivo(id), a);
    assert.ok(a.formas >= 3, `${id}: formas`);
    assert.ok(a.anim >= 1, `${id}: precisa de ao menos um grupo animado`);
  }
  assert.throws(() => motivo("inexistente"));
});

test("a arte não contém script nem referência externa (SVG só com formas)", () => {
  const texto = JSON.stringify(IDS.map(motivo));
  assert.doesNotMatch(texto, /<|script|href|url\(|http/i);
});

// Razões publicadas no guia do protótipo (selo: 4% da cor do tema sobre a superfície).
const GUIA = {
  academia: [6.15, 7.84], corrida: [5.88, 8.46], natacao: [5.94, 9.52], churrasco: [6.11, 8.84], carnaval: [6.09, 8.3],
  futebol: [5.84, 9.38], aniversario: [6.03, 8.22], viagem: [5.76, 8.47], cafe: [5.54, 8.76], musica: [6.3, 7.52],
};
test("as razões de contraste do selo batem com as do guia de implementação (tolerância 0,05)", () => {
  for (const x of cat.temas) {
    ["light", "dark"].forEach((m, i) => {
      const surface = t.color["bg.surface"][m];
      const r = contraste(x.cor[m], mix(x.cor[m], surface, 0.04));
      assert.ok(Math.abs(r - GUIA[x.id][i]) <= 0.05, `${x.id} ${m}: calculado ${r.toFixed(2)}, guia ${GUIA[x.id][i]}`);
    });
  }
});

test("cada tema tem ícone linear do selo (24x24) e grafismo só com traços e pontos em currentColor", () => {
  for (const id of IDS) {
    assert.match(ICONES_SELO[id] ?? "", /^[MmLlHhVvAaQqTtCcSsZz0-9 .,\-]+$/, `${id}: ícone`);
    const g = grafismo(id);
    assert.ok(g.o > 0 && g.o <= 0.3, `${id}: opacidade`);
    assert.ok(g.nos.length >= 1);
    for (const n of g.nos) {
      assert.ok(n.k === "path" || n.k === "circle", `${id}: nó ${n.k}`);
      assert.equal(n.stroke ?? n.fill, "currentColor", `${id}: usa a cor do tema`);
    }
  }
  assert.throws(() => grafismo("inexistente"));
});

test("o CSS gerado traz a cor de cada tema, anima só com data-anima e nunca em loop infinito", () => {
  const css = cssTemasPost();
  for (const x of cat.temas) assert.ok(css.includes(`[data-tema-post="${x.id}"] { --tp-l: ${x.cor.light}; --tp-d: ${x.cor.dark}; }`), x.id);
  assert.doesNotMatch(css, /infinite/);
  for (const linha of css.split("\n").filter((l) => /animation/.test(l) && !l.startsWith("@keyframes"))) {
    assert.match(linha, /data-anima="1"/, linha);
  }
});

test("o TypeScript gerado cobre os 10 temas com motivo, grafismo, selo e teto", () => {
  const ts = tsTemasPost();
  for (const id of IDS) assert.ok(ts.includes(`"id":"${id}"`), id);
  assert.match(ts, /TETO_TEMA_POST = \{"aplicacoes":3,"horas":24,"simultaneas":2\}/);
  assert.doesNotMatch(JSON.stringify(temasCompletos()), /<|script|href|url\(|http/i);
});
