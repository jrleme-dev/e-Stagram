import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// Regressão do ticket 62: "Ver agora" (e Desligar/Criar data extra) só mudam a tela se a Administração tiver o provedor do tema,
// que é quem reaplica data-festivo no <html>. Sem ele, o clique não tinha efeito visível.
test("o layout da Administração monta o provedor do tema festivo", () => {
  const fonte = readFileSync(new URL("../../app/admin/layout.tsx", import.meta.url), "utf8");
  assert.match(fonte, /<ProvedorFestivo\b/);
  assert.match(fonte, /<ScriptFestivo\b/);
});

test("a prévia vale mesmo com o tema desligado no aparelho", () => {
  const fonte = readFileSync(new URL("./preferencia.ts", import.meta.url), "utf8");
  assert.match(fonte, /temaLigado:\s*previaPaleta !== null \|\| lerAtivo\(\)/);
});
