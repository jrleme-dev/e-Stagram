import { readFile } from "node:fs/promises";
import test from "node:test";
import assert from "node:assert/strict";

// Aponte AGENDA_PDF_TESTE para a amostra de 23/12/2026, fora do repositório.
test("importação real da Diária de 23/12: sete candidatas, sem imagens do cabeçalho", {
  skip: !process.env.AGENDA_PDF_TESTE,
}, async () => {
  const { lerPdfAgenda } = await import("./ler.ts");
  const r = await lerPdfAgenda(await readFile(process.env.AGENDA_PDF_TESTE!), {
    tipo: "diaria", dataEscolhida: "2026-12-23",
  });
  assert.equal(r.fotos?.length, 7);
  assert.deepEqual(r.fotos?.map(f=>f.vertical), [true,false,false,false,false,false,false]);
  assert.equal(r.resumo.imagensIgnoradas, 3);
  assert(!r.alertas.some(a=>a.texto.includes("número em destaque")));
});
