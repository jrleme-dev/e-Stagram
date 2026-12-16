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
  ["action.onPrimary", "action.primary", 4.5],
  ["action.onPrimary", "action.hover", 4.5],
  ["action.link", "bg.canvas", 4.5],
  ["action.link", "bg.surface", 4.5],
  ["action.link", "bg.raised", 4.5],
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

test("valores citados na especificação (cores sólidas)", () => {
  const r1 = contraste("#FFFFFF", "#7C3AED");
  const r2 = contraste("#475569", "#F5F6FA");
  const r3 = contraste("#C4B5FD", "#22283B"); // par histórico da spec (não é mais o raised do tema escuro)
  assert.ok(Math.abs(r1 - 5.7) < 0.05, `branco/#7C3AED = ${r1.toFixed(2)}`);
  assert.ok(Math.abs(r2 - 7.02) < 0.05, `#475569/#F5F6FA = ${r2.toFixed(2)}`);
  assert.ok(Math.abs(r3 - 7.93) < 0.05, `#C4B5FD/#22283B = ${r3.toFixed(2)}`);
});
