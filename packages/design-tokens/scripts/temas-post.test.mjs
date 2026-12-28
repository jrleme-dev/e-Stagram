import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { tokens as t, contraste } from "./lib.mjs";
import { motivo, ANIMACOES } from "./arte-temas-post.mjs";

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

test("o selo (cor do tema sobre 14% do tema no fundo do cartão) tem contraste de texto >= 4.5", () => {
  for (const m of ["light", "dark"]) {
    const surface = t.color["bg.surface"][m];
    for (const x of cat.temas) {
      const fundo = mix(x.cor[m], surface, 0.14);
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
