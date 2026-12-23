import { test } from "node:test";
import assert from "node:assert/strict";
import { scriptFestivo } from "./festivos-script.ts";

type Raiz = { dataset: Record<string, string | undefined> };
function rodar(paleta: string | null, guardado: Record<string, string>, inicial: Record<string, string> = {}): Record<string, string | undefined> {
  const raiz: Raiz = { dataset: { ...inicial } };
  new Function("document", "localStorage", scriptFestivo(paleta))({ documentElement: raiz }, { getItem: (k: string) => guardado[k] ?? null });
  return raiz.dataset;
}

test("script do tema: liga a paleta do dia com decoração por padrão", () => {
  assert.deepEqual(rodar("natal", {}), { festivo: "natal", efeitos: "2" });
});

test("script do tema: exceção que desliga a data tira o tema que o servidor pintou", () => {
  assert.deepEqual(rodar(null, {}, { festivo: "natal", efeitos: "2" }), {});
});

test("script do tema: extra da Administração troca a paleta pintada pelo servidor", () => {
  assert.deepEqual(rodar("junina", {}, { festivo: "natal", efeitos: "2" }), { festivo: "junina", efeitos: "2" });
});

test("script do tema: preferência do aparelho desligada remove tema e efeitos", () => {
  assert.deepEqual(rodar("natal", { "estagram-festivo": "0" }, { festivo: "natal", efeitos: "2" }), {});
});

test("script do tema: só efeitos desligados mantém as cores", () => {
  assert.deepEqual(rodar("natal", { "estagram-festivo-efeitos": "0" }, { festivo: "natal", efeitos: "2" }), { festivo: "natal" });
});

test("script do tema: paleta fora da lista nunca entra no código gerado", () => {
  const s = scriptFestivo('x";alert(1);//');
  assert.ok(!s.includes("alert"));
  assert.deepEqual(rodar('x";alert(1);//', {}, { festivo: "natal" }), {});
});
