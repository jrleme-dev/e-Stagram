import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { atributosVisuais, partesVisiveis, type EstadoBotao, type Etapa, type Tela } from "./festivos-efeitos.ts";
import { estadoVisual } from "./festivos.ts";
import { IDS_FESTIVOS } from "../../../../packages/design-tokens/dist/festivos.generated.ts";

test("estadoVisual: tema exige preferência ligada e data válida; decoração exige tema e efeitos", () => {
  let n = 0;
  for (const festa of [false, true]) for (const tema of [false, true]) for (const efeitos of [false, true]) {
    const v = estadoVisual(festa, tema, efeitos);
    assert.equal(v.tema, festa && tema);
    assert.equal(v.decoracao, festa && tema && efeitos);
    n++;
  }
  assert.equal(n, 8);
});

test("tema desligado suprime tudo e preserva a escolha de efeitos para a reativação", () => {
  const desligado = atributosVisuais({ paleta: "natal", temaLigado: false, efeitosLigados: true });
  assert.deepEqual(desligado, { festivo: null, efeitos: null, quieto: false });
  const religado = atributosVisuais({ paleta: "natal", temaLigado: true, efeitosLigados: true });
  assert.deepEqual(religado, { festivo: "natal", efeitos: "2", quieto: false });
});

test("só efeitos desligados mantém a paleta e remove filetes, enfeites, motivos, faixas e brilhos", () => {
  const a = atributosVisuais({ paleta: "natal", temaLigado: true, efeitosLigados: false });
  assert.equal(a.festivo, "natal");
  assert.deepEqual(partesVisiveis(a, "feed", "ativo"), { cores: true, filete: false, enfeite: false, motivo: false, faixa: false, brilho: false });
});

test("no padrão (sem data) não existe arte nenhuma", () => {
  const a = atributosVisuais({ paleta: null, temaLigado: true, efeitosLigados: true });
  assert.deepEqual(partesVisiveis(a, "feed", "ativo"), { cores: false, filete: false, enfeite: false, motivo: false, faixa: false, brilho: false });
});

test("matriz de 1.440 combinações (9 temas x 2 modos x 2 decorações x 2 etapas x 2 telas x 5 botões x 2 movimentos)", () => {
  const temas: (string | null)[] = [null, ...IDS_FESTIVOS];
  let casos = 0, asserts = 0;
  for (const paleta of temas) for (const modo of ["claro", "escuro"]) for (const deco of [false, true]) for (const etapa of ["1", "2"] as Etapa[])
    for (const tela of ["feed", "login"] as Tela[]) for (const botao of ["ativo", "desabilitado", "carregando", "confirmacao", "destrutivo"] as EstadoBotao[])
      for (const quieto of [false, true]) {
        casos++;
        assert.ok(modo === "claro" || modo === "escuro"); // o modo não altera as partes: só as cores (testadas no contraste)
        const a = atributosVisuais({ paleta, temaLigado: true, efeitosLigados: deco, etapa, quieto });
        const p = partesVisiveis(a, tela, botao);
        const decorada = paleta !== null && deco;
        assert.equal(p.cores, paleta !== null); asserts++;
        assert.equal(p.filete, decorada); asserts++;
        assert.equal(p.enfeite, decorada && botao === "ativo"); asserts++;
        assert.equal(p.motivo, decorada && etapa === "2" && tela === "feed" && paleta !== "trabalhador" && paleta !== "junina"); asserts++;
        assert.equal(p.faixa, decorada && etapa === "2" && ["natal", "criancas", "junina"].includes(paleta ?? "")); asserts++;
        assert.equal(p.brilho, decorada && etapa === "2" && !quieto); asserts++;
        if (etapa === "1") assert.ok(!p.motivo && !p.faixa && !p.brilho); asserts++;
      }
  assert.equal(casos, 1440);
  console.log(`51e: ${casos} combinações, ${asserts} asserções`);
});

test("CSS dos efeitos: só tokens (nenhuma cor literal) e movimentos conforme o 51e", () => {
  const css = readFileSync(new URL("../app/festivos-efeitos.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(css), "cor hexadecimal literal");
  assert.ok(!/\brgba?\(|\bhsla?\(/.test(css), "cor funcional literal");
  assert.match(css, /animation: brilho-festivo 1050ms ease-in-out 2;/); // dois ciclos de 1.050 ms
  assert.ok(!/infinite/.test(css), "nada em loop");
  assert.ok(!/transform:\s*(scale|translate)/.test(css), "sem escala nem deslocamento");
  assert.match(css, /\.enfeite-botao[\s\S]*pointer-events: none/);
  assert.match(css, /height: 10px/); // faixa de 10 px (máx. 12)
});
