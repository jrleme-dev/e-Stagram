import { test } from "node:test";
import assert from "node:assert/strict";
import { tokens as t, contraste, hsl } from "./lib.mjs";
import { festivos, pascoa, enesimo, janela, somarDias, festivoDoDia, casos } from "./calendario.mjs";

const TEMAS = ["light", "dark"];
const HEX = /^#[0-9A-F]{6}$/;
// Chaves que um tema festivo PODE trocar. Botão primário, erro, sucesso, aviso e texto nunca mudam.
const PERMITIDAS = ["bg.canvas", "bg.raised", "selection", "action.link", "focus.ring", "accent.destaque", "brand.gradient", "borderGradient"];
const COR = (pal, tema, nome) => pal[tema][nome] ?? t.color[nome][tema];

test("todas as datas têm paleta e vice-versa", () => {
  assert.deepEqual(festivos.datas.map((d) => d.id).sort(), Object.keys(festivos.paletas).sort());
});

test("paletas só trocam o permitido e usam hex válido", () => {
  for (const [id, pal] of Object.entries(festivos.paletas)) {
    for (const tema of TEMAS) {
      for (const [k, v] of Object.entries(pal[tema])) {
        assert.ok(PERMITIDAS.includes(k), `${id}.${tema}: chave proibida ${k}`);
        for (const c of Array.isArray(v) ? v : [v]) assert.match(c, HEX, `${id}.${tema}.${k}`);
        if (Array.isArray(v)) assert.equal(v.length, 3, `${id}.${tema}.${k} precisa de 3 cores`);
      }
      for (const k of PERMITIDAS) assert.ok(k in pal[tema], `${id}.${tema}: falta ${k}`);
    }
  }
});

// Mesmos pares do tema base, recalculados com as cores do tema festivo.
const PARES = [
  ["text.primary", "bg.canvas", 4.5], ["text.primary", "bg.raised", 4.5], ["text.primary", "selection", 4.5],
  ["text.secondary", "bg.canvas", 4.5], ["text.secondary", "bg.raised", 4.5], ["text.secondary", "selection", 4.5],
  ["text.muted", "bg.canvas", 4.5], ["text.muted", "bg.raised", 4.5],
  ["action.link", "bg.canvas", 4.5], ["action.link", "bg.surface", 4.5], ["action.link", "bg.raised", 4.5], ["action.link", "selection", 4.5],
  ["accent.destaque", "bg.canvas", 4.5], ["accent.destaque", "bg.surface", 4.5], ["accent.destaque", "bg.raised", 4.5], ["accent.destaque", "selection", 4.5],
  ["focus.ring", "bg.canvas", 3], ["focus.ring", "bg.surface", 3], ["focus.ring", "bg.raised", 3],
  ["border.control", "bg.canvas", 3], ["border.control", "bg.raised", 3],
  ["status.error", "bg.canvas", 4.5], ["status.error", "bg.raised", 4.5],
  ["status.success", "bg.canvas", 4.5], ["status.success", "bg.raised", 4.5],
  ["status.warning", "bg.canvas", 4.5], ["status.warning", "bg.raised", 4.5],
  ["accent.info", "bg.canvas", 4.5], ["accent.info", "bg.raised", 4.5],
  ["action.primary", "bg.canvas", 3],
];
for (const [id, pal] of Object.entries(festivos.paletas)) {
  for (const tema of TEMAS) {
    for (const [fg, bg, min] of PARES) {
      test(`${id} ${tema}: ${fg} sobre ${bg} >= ${min}:1`, () => {
        const r = contraste(COR(pal, tema, fg), COR(pal, tema, bg));
        assert.ok(r >= min, `${r.toFixed(2)}:1`);
      });
    }
    // O brilho do jogo de espera não muda; link e texto continuam legíveis sobre ele.
    for (const [pos, cor] of t.backdrop[tema]) {
      for (const fg of ["text.primary", "text.secondary", "action.link"]) {
        test(`${id} ${tema}: ${fg} sobre brilho ${pos} >= 4.5:1`, () => {
          assert.ok(contraste(COR(pal, tema, fg), cor) >= 4.5);
        });
      }
    }
    // Borda em degradê: cada tom precisa de 3:1 contra o cartão e contra o fundo.
    for (const cor of pal[tema].borderGradient) {
      for (const bg of ["bg.surface", "bg.canvas"]) {
        test(`${id} ${tema}: borda ${cor} sobre ${bg} >= 3:1`, () => {
          assert.ok(contraste(cor, COR(pal, tema, bg)) >= 3, `${contraste(cor, COR(pal, tema, bg)).toFixed(2)}:1`);
        });
      }
    }
    // O botão primário não muda, então o rótulo continua legível (sem exceção por tema).
    test(`${id} ${tema}: botão primário intacto`, () => {
      assert.ok(!("action.primary" in pal[tema]) && !("status.error" in pal[tema]) && !("status.success" in pal[tema]));
    });
  }
}

// Link e destaque nunca na família do vermelho de erro (matiz de 340° a 14°, saturação alta), para não parecer erro.
const ehVermelhoDeErro = (hex) => {
  const [h, s] = hsl(hex);
  return s >= 0.25 && (h >= 340 || h <= 14);
};
test("link, destaque e foco fora da família do vermelho de erro", () => {
  for (const [id, pal] of Object.entries(festivos.paletas)) {
    for (const tema of TEMAS) {
      for (const k of ["action.link", "accent.destaque", "focus.ring"]) {
        assert.ok(!ehVermelhoDeErro(pal[tema][k]), `${id}.${tema}.${k} = ${pal[tema][k]} parece o vermelho de erro`);
      }
    }
  }
  assert.ok(ehVermelhoDeErro(t.color["status.error"].light) && ehVermelhoDeErro("#FF5A5A")); // sanidade do detector
});

test("cada paleta é distinta do tema base e das demais (fundo)", () => {
  const vistos = new Map();
  for (const [id, pal] of Object.entries(festivos.paletas)) {
    for (const tema of TEMAS) {
      assert.notEqual(pal[tema]["bg.canvas"], t.color["bg.canvas"][tema], `${id}.${tema} igual ao base`);
      const chave = `${tema}:${pal[tema]["bg.canvas"]}`;
      assert.ok(!vistos.has(chave), `${id} repete o fundo de ${vistos.get(chave)}`);
      vistos.set(chave, id);
    }
  }
});

// --- Datas ---
test("Páscoa 2026–2035", () => {
  const esperado = { 2026: "04-05", 2027: "03-28", 2028: "04-16", 2029: "04-01", 2030: "04-21", 2031: "04-13", 2032: "03-28", 2033: "04-17", 2034: "04-09", 2035: "03-25" };
  for (const [ano, md] of Object.entries(esperado)) assert.equal(pascoa(+ano), `${ano}-${md}`);
});
test("Dia das Mães e dos Pais (2º domingo) 2026–2035", () => {
  const maes = { 2026: "05-10", 2027: "05-09", 2028: "05-14", 2029: "05-13", 2030: "05-12", 2031: "05-11", 2032: "05-09", 2033: "05-08", 2034: "05-14", 2035: "05-13" };
  const pais = { 2026: "08-09", 2027: "08-08", 2028: "08-13", 2029: "08-12", 2030: "08-11", 2031: "08-10", 2032: "08-08", 2033: "08-14", 2034: "08-13", 2035: "08-12" };
  for (const [a, md] of Object.entries(maes)) assert.equal(enesimo(+a, 5, 0, 2), `${a}-${md}`);
  for (const [a, md] of Object.entries(pais)) assert.equal(enesimo(+a, 8, 0, 2), `${a}-${md}`);
});
test("janelas: sábado a segunda (Páscoa), sexta a domingo (Mães e Pais), Ano Novo vira o ano", () => {
  const d = (id) => festivos.datas.find((x) => x.id === id);
  assert.deepEqual(janela(d("pascoa"), 2026), ["2026-04-04", "2026-04-06"]);
  assert.deepEqual(janela(d("maes"), 2026), ["2026-05-08", "2026-05-10"]);
  assert.deepEqual(janela(d("pais"), 2026), ["2026-08-07", "2026-08-09"]);
  assert.deepEqual(janela(d("anoNovo"), 2026), ["2026-12-28", "2027-01-01"]);
  assert.deepEqual(janela(d("natal"), 2026), ["2026-12-20", "2026-12-25"]);
  assert.deepEqual(janela(d("criancas"), 2026), ["2026-10-12", "2026-10-12"]);
});
test("dia a dia: bordas das janelas e dias sem tema", () => {
  assert.equal(festivoDoDia("2026-12-19"), null);
  assert.equal(festivoDoDia("2026-12-20"), "natal");
  assert.equal(festivoDoDia("2026-12-25"), "natal");
  assert.equal(festivoDoDia("2026-12-26"), null);
  assert.equal(festivoDoDia("2026-12-27"), null);
  assert.equal(festivoDoDia("2026-12-28"), "anoNovo");
  assert.equal(festivoDoDia("2026-12-31"), "anoNovo");
  assert.equal(festivoDoDia("2027-01-01"), "anoNovo");
  assert.equal(festivoDoDia("2027-01-02"), null);
  assert.equal(festivoDoDia("2026-04-03"), null); // Sexta-feira Santa não tem tema
  assert.equal(festivoDoDia("2026-04-04"), "pascoa");
  assert.equal(festivoDoDia("2026-04-06"), "pascoa");
  assert.equal(festivoDoDia("2026-04-07"), null);
  assert.equal(festivoDoDia("2026-05-01"), "trabalhador");
  assert.equal(festivoDoDia("2026-05-07"), null);
  assert.equal(festivoDoDia("2026-05-08"), "maes");
  assert.equal(festivoDoDia("2026-06-24"), "junina");
  assert.equal(festivoDoDia("2026-10-12"), "criancas");
  assert.equal(festivoDoDia("2026-10-31"), null); // Halloween e Carnaval ficam de fora
});
test("o admin desliga uma data só neste ano e a regra não quebra", () => {
  assert.equal(festivoDoDia("2026-12-23", ["natal"]), null);
  assert.equal(festivoDoDia("2026-12-28", ["natal"]), "anoNovo");
});
test("sem sobreposição entre as datas padrão em 2026–2035 (e, se houver, vence a que começou por último)", () => {
  for (let ano = 2026; ano <= 2035; ano++) {
    const js = festivos.datas.map((d) => ({ id: d.id, j: janela(d, ano) }));
    for (let i = 0; i < js.length; i++) for (let k = i + 1; k < js.length; k++) {
      const [a, b] = [js[i].j, js[k].j];
      assert.ok(a[1] < b[0] || b[1] < a[0], `${js[i].id} e ${js[k].id} se sobrepõem em ${ano}`);
    }
  }
});
test("somarDias não depende do fuso nem do horário de verão", () => {
  assert.equal(somarDias("2026-03-07", 1), "2026-03-08");
  assert.equal(somarDias("2026-12-31", 1), "2027-01-01");
  assert.equal(somarDias("2028-02-28", 1), "2028-02-29");
});
test("tabela de conferência cobre 2026–2035 com todas as datas", () => {
  const c = casos(2026, 2035);
  assert.equal(c.length, 10 * festivos.datas.length);
});
