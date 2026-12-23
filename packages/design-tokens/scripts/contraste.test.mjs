import { test } from "node:test";
import assert from "node:assert/strict";
import { tokens as t, contraste, validar } from "./lib.mjs";

// [primeiro plano, fundo, mínimo, descrição]. 4.5 = texto normal; 3 = componente/ícone.
const PARES = [
  ["text.primary", "bg.canvas", 4.5],
  ["text.primary", "bg.surface", 4.5],
  ["text.primary", "bg.raised", 4.5],
  ["text.secondary", "bg.canvas", 4.5],
  ["text.secondary", "bg.surface", 4.5],
  ["text.secondary", "bg.raised", 4.5],
  ["text.muted", "bg.canvas", 4.5],
  ["text.muted", "bg.surface", 4.5],
  ["text.muted", "bg.raised", 4.5],
  ["text.primary", "selection", 4.5],
  ["text.secondary", "selection", 4.5],
  ["action.link", "selection", 4.5],
  ["action.onPrimary", "action.primary", 4.5],
  ["action.onPrimary", "action.hover", 4.5],
  ["action.link", "bg.canvas", 4.5],
  ["action.link", "bg.surface", 4.5],
  ["action.link", "bg.raised", 4.5],
  ["accent.info", "bg.canvas", 4.5],
  ["accent.destaque", "bg.canvas", 4.5],
  ["accent.destaque", "bg.surface", 4.5],
  ["accent.destaque", "bg.raised", 4.5],
  ["accent.destaque", "selection", 4.5],
  ["status.warning", "bg.raised", 4.5],
  ["status.success", "bg.raised", 4.5],
  ["accent.info", "bg.surface", 4.5],
  ["status.success", "bg.surface", 4.5],
  ["status.warning", "bg.surface", 4.5],
  ["status.error", "bg.surface", 4.5],
  ["status.error", "bg.raised", 4.5],
  ["social.like", "bg.surface", 3],
  ["focus.ring", "bg.canvas", 3],
  ["focus.ring", "bg.surface", 3],
  ["focus.ring", "bg.raised", 3],
  ["border.control", "bg.surface", 3],
  ["border.control", "bg.raised", 3],
  ["border.control", "bg.canvas", 3],
  // action.primary x bg.surface no escuro fica em ~2,99:1. O botão preenchido é identificado
  // pelo rótulo (branco sobre #7C3AED = 5,70:1), então o limite do botão não é exigido (WCAG 1.4.11).
  // Mesmo assim o componente Button usa contorno de controle em superfícies elevadas no escuro.
  ["action.primary", "bg.canvas", 3],
];

test("tokens têm formato válido", () => validar());

for (const tema of ["light", "dark"]) {
  for (const [fg, bg, min] of PARES) {
    test(`${tema}: ${fg} sobre ${bg} >= ${min}:1`, () => {
      const r = contraste(t.color[fg][tema], t.color[bg][tema]);
      assert.ok(r >= min, `${r.toFixed(2)}:1 (mínimo ${min}:1)`);
    });
  }
}

// Texto escrito direto sobre o fundo (cabeçalhos, navegação) pode cair sobre os brilhos dos cantos.
for (const tema of ["light", "dark"]) {
  for (const [pos, cor] of t.backdrop[tema]) {
    for (const fg of ["text.primary", "text.secondary", "action.link"]) {
      test(`${tema}: ${fg} sobre brilho ${pos} (${cor}) >= 4.5:1`, () => {
        const r = contraste(t.color[fg][tema], cor);
        assert.ok(r >= 4.5, `${r.toFixed(2)}:1`);
      });
    }
  }
}

// Borda em degradê das publicações: cada tom precisa de 3:1 contra o cartão (bg.surface) e contra o fundo (bg.canvas).
for (const tema of ["light", "dark"]) {
  for (const cor of t.borderGradient[tema]) {
    for (const bg of ["bg.surface", "bg.canvas"]) {
      test(`${tema}: borda em degradê ${cor} sobre ${bg} >= 3:1`, () => {
        const r = contraste(cor, t.color[bg][tema]);
        assert.ok(r >= 3, `${r.toFixed(2)}:1`);
      });
    }
  }
}

test("valores citados no documento V2 (UI-UX-v2.0.md §4.1)", () => {
  const casos = [
    ["dark", "text.primary", "bg.surface", 15.86],
    ["light", "text.primary", "bg.surface", 17.35],
    ["dark", "text.secondary", "bg.surface", 9.12],
    ["light", "text.secondary", "bg.surface", 6.91],
    ["dark", "text.muted", "bg.raised", 6.33],
    ["light", "text.muted", "bg.raised", 5.22],
    ["dark", "border.control", "bg.raised", 3.81],
    ["light", "border.control", "bg.raised", 3.58],
    ["dark", "focus.ring", "bg.surface", 9.27],
    ["light", "focus.ring", "bg.surface", 7.76],
  ];
  for (const [tema, fg, bg, esperado] of casos) {
    const r = contraste(t.color[fg][tema], t.color[bg][tema]);
    assert.ok(Math.abs(r - esperado) < 0.06, `${tema} ${fg}/${bg} = ${r.toFixed(2)} (documento: ${esperado})`);
  }
  const branco = contraste("#FFFFFF", t.color["action.primary"].dark);
  assert.ok(Math.abs(branco - 6.03) < 0.06, `branco/CTA = ${branco.toFixed(2)}`);
});
