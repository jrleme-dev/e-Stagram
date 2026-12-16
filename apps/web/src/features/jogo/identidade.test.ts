import test from "node:test";
import assert from "node:assert/strict";
import {
  VALIDADE_MS, RENOVAR_APOS_MS, fotoValida, iniciais, lerIdentidadeBruta, montarIdentidade, precisaRenovar, recordeValido,
} from "./identidade.ts";

const FOTO = "data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==";
const AGORA = 1_800_000_000_000;

test("só aceita foto em base64 de webp, png ou jpeg", () => {
  assert.equal(fotoValida(FOTO), true);
  assert.equal(fotoValida("data:image/png;base64,iVBORw0KGgo="), true);
  assert.equal(fotoValida("data:image/svg+xml;base64,PHN2Zz4="), false, "svg pode carregar script");
  assert.equal(fotoValida("https://exemplo.com/a.png"), false);
  assert.equal(fotoValida("javascript:alert(1)"), false);
  assert.equal(fotoValida('data:image/webp;base64,AAAA" onerror="x'), false);
  assert.equal(fotoValida("data:image/webp;base64," + "A".repeat(30_000)), false, "grande demais");
  assert.equal(fotoValida(42), false);
});

test("ida e volta preserva a identidade; foto inválida vira null", () => {
  const i = montarIdentidade("ana.silva", "Ana Silva", FOTO, AGORA);
  assert.deepEqual(lerIdentidadeBruta(JSON.stringify(i), AGORA + 1000), i);
  assert.equal(montarIdentidade("ana.silva", "Ana", "https://x/y.png", AGORA).foto, null);
  assert.equal(montarIdentidade("ana.silva", "Ana", null, AGORA).foto, null);
});

test("lê com desconfiança: vazio, lixo, versão, usuário, nome, data e validade", () => {
  const ok = montarIdentidade("ana.silva", "Ana", FOTO, AGORA);
  assert.equal(lerIdentidadeBruta(null, AGORA), null);
  assert.equal(lerIdentidadeBruta("", AGORA), null);
  assert.equal(lerIdentidadeBruta("{não é json", AGORA), null);
  assert.equal(lerIdentidadeBruta("[]", AGORA), null);
  assert.equal(lerIdentidadeBruta(JSON.stringify({ ...ok, v: 2 }), AGORA), null);
  assert.equal(lerIdentidadeBruta(JSON.stringify({ ...ok, usuario: "<img src=x>" }), AGORA), null);
  assert.equal(lerIdentidadeBruta(JSON.stringify({ ...ok, nome: "x".repeat(81) }), AGORA), null);
  assert.equal(lerIdentidadeBruta(JSON.stringify({ ...ok, foto: "data:text/html;base64,AAAA" }), AGORA), null);
  assert.equal(lerIdentidadeBruta(JSON.stringify({ ...ok, salvoEm: AGORA + 10 * 60_000 }), AGORA), null, "data no futuro");
  assert.equal(lerIdentidadeBruta(JSON.stringify(ok), AGORA + VALIDADE_MS + 1), null, "vencida");
  assert.notEqual(lerIdentidadeBruta(JSON.stringify(ok), AGORA + VALIDADE_MS - 1), null);
  assert.equal(lerIdentidadeBruta("x".repeat(100_000), AGORA), null);
});

test("renova quando falta, é de outra pessoa ou está velha", () => {
  const i = montarIdentidade("ana.silva", "Ana", FOTO, AGORA);
  assert.equal(precisaRenovar(null, "ana.silva", AGORA), true);
  assert.equal(precisaRenovar(i, "bruno", AGORA), true);
  assert.equal(precisaRenovar(i, "ana.silva", AGORA + 1000), false);
  assert.equal(precisaRenovar(i, "ana.silva", AGORA + RENOVAR_APOS_MS + 1), true);
});

test("iniciais e recorde", () => {
  assert.equal(iniciais("Ana Maria Silva"), "AS");
  assert.equal(iniciais("ana"), "A");
  assert.equal(iniciais("  "), "?");
  assert.equal(recordeValido("1200"), 1200);
  for (const ruim of [null, "", "-5", "1.5", "abc", "99999999999"]) assert.equal(recordeValido(ruim), 0);
});
