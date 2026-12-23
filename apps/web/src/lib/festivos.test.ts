import { test } from "node:test";
import assert from "node:assert/strict";
import { casos, festivoDoDia as referencia, festivos } from "../../../../packages/design-tokens/scripts/calendario.mjs";
import { chaveDesligada, chaveDispensa, enesimo, festivoDoDia, hojeBrasilia, janela, lerExcecoes, pascoa, somarDias } from "./festivos.ts";
import { DATAS_FESTIVAS } from "../../../../packages/design-tokens/dist/festivos.generated.ts";

test("janelas iguais à referência (tabela 2026–2035)", () => {
  for (const c of casos(2026, 2035) as { id: string; ano: number; inicio: string; fim: string }[]) {
    const d = DATAS_FESTIVAS.find((x) => x.id === c.id)!;
    assert.deepEqual(janela(d, c.ano), [c.inicio, c.fim], `${c.id} ${c.ano}`);
  }
});

test("dia a dia igual à referência de 2026 a 2030 (todas as datas)", () => {
  for (let ms = Date.UTC(2026, 0, 1); ms < Date.UTC(2031, 0, 1); ms += 86_400_000) {
    const d = new Date(ms).toISOString().slice(0, 10);
    assert.equal(festivoDoDia(d)?.chave ?? null, referencia(d), d);
  }
});

test("Páscoa, 2º domingo e soma de dias", () => {
  assert.equal(pascoa(2026), "2026-04-05");
  assert.equal(pascoa(2027), "2027-03-28");
  assert.equal(enesimo(2026, 5, 0, 2), "2026-05-10");
  assert.equal(enesimo(2026, 8, 0, 2), "2026-08-09");
  assert.equal(somarDias("2026-12-31", 1), "2027-01-01");
  assert.equal(somarDias("2028-02-28", 1), "2028-02-29");
});

test("bordas das janelas e dias sem tema", () => {
  const c = (d: string) => festivoDoDia(d)?.chave ?? null;
  assert.equal(c("2026-12-19"), null);
  assert.equal(c("2026-12-20"), "natal");
  assert.equal(c("2026-12-25"), "natal");
  assert.equal(c("2026-12-26"), null);
  assert.equal(c("2026-12-27"), null);
  assert.equal(c("2026-12-28"), "anoNovo");
  assert.equal(c("2027-01-01"), "anoNovo");
  assert.equal(c("2027-01-02"), null);
  assert.equal(c("2027-03-26"), null);
  assert.equal(c("2027-03-27"), "pascoa");
  assert.equal(c("2027-03-29"), "pascoa");
  assert.equal(c("2027-03-30"), null);
  assert.equal(c("not-a-date"), null);
  assert.equal(c("2026-02-30"), null);
});

test("só Natal, Ano Novo, Páscoa, Mães, Pais e Crianças têm faixa; Trabalhador e Junina não", () => {
  const b = (d: string) => festivoDoDia(d)?.banner;
  assert.equal(b("2026-12-23"), true);
  assert.equal(b("2026-04-05"), true);
  assert.equal(b("2026-05-10"), true);
  assert.equal(b("2026-10-12"), true);
  assert.equal(b("2026-05-01"), false);
  assert.equal(b("2026-06-24"), false);
});

test("desligar uma data vale só para aquele ano", () => {
  const ex = { desligadas: [chaveDesligada("natal", 2026)], extras: [] };
  assert.equal(festivoDoDia("2026-12-23", ex), null);
  assert.equal(festivoDoDia("2027-12-23", ex)?.chave, "natal");
  const virada = { desligadas: [chaveDesligada("anoNovo", 2026)], extras: [] };
  assert.equal(festivoDoDia("2027-01-01", virada), null);
  assert.equal(festivoDoDia("2027-12-30", virada)?.chave, "anoNovo");
});

test("extra da Administração vence a padrão; faixa só com saudação", () => {
  const extra = { id: "11111111-1111-4111-8111-111111111111", nome: "Aniversário", saudacao: null, paleta: "pais", inicio: "2026-12-22", fim: "2026-12-24" };
  const r = festivoDoDia("2026-12-23", { desligadas: [], extras: [extra] })!;
  assert.equal(r.chave, `extra:${extra.id}`);
  assert.equal(r.paleta, "pais");
  assert.equal(r.banner, false);
  const com = festivoDoDia("2026-12-23", { desligadas: [], extras: [{ ...extra, saudacao: "Parabéns, time!" }] })!;
  assert.equal(com.banner, true);
  assert.equal(com.saudacao, "Parabéns, time!");
  assert.equal(festivoDoDia("2026-12-25", { desligadas: [], extras: [extra] })?.chave, "natal");
});

test("exceção malformada é ignorada", () => {
  const ex = lerExcecoes({ desligadas: ["x", 3, "natal:2026"], extras: [{ id: "nao-uuid" }, { id: "11111111-1111-4111-8111-111111111111", nome: "A", paleta: "cor-livre", inicio: "2026-01-01", fim: "2026-01-02" }, null, 7] });
  assert.deepEqual(ex.desligadas, ["natal:2026"]);
  assert.equal(ex.extras.length, 0);
  assert.deepEqual(lerExcecoes(null), { desligadas: [], extras: [] });
});

test("hoje em Brasília não depende do fuso do aparelho", () => {
  assert.equal(hojeBrasilia(new Date("2026-12-24T02:30:00Z")), "2026-12-23"); // 23:30 em Brasília
  assert.equal(hojeBrasilia(new Date("2026-12-24T03:00:00Z")), "2026-12-24");
  assert.equal(hojeBrasilia(new Date("2027-01-01T01:00:00Z")), "2026-12-31");
});

test("chave de dispensa: por conta, data e ano de início (inclusive em 1º de janeiro)", () => {
  const f = festivoDoDia("2027-01-01")!;
  assert.equal(chaveDispensa("u1", f), "estagram-festivo-dispensa:u1:anoNovo:2026");
  assert.notEqual(chaveDispensa("u2", f), chaveDispensa("u1", f));
  assert.equal(festivos.datas.length, DATAS_FESTIVAS.length);
});
