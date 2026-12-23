import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("./acesso.module.css", import.meta.url), "utf8");

test("botão de tema do login fica acima do conteúdo animado (o clique precisa cair no botão)", () => {
  const regra = css.match(/^\.authTema \{([^}]*)\}/m);
  assert.ok(regra, "regra .authTema ausente");
  assert.match(regra[1], /position:\s*absolute/);
  const z = regra[1].match(/z-index:\s*(\d+)/);
  assert.ok(z && Number(z[1]) >= 1, "o botão precisa de z-index");
});
