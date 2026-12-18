import test from "node:test";
import assert from "node:assert/strict";
import { sessaoDeRecuperacaoRecente } from "./recuperacao.ts";

const agora = 1_800_000_000;

test("só vale o otp recente", () => {
  assert.equal(sessaoDeRecuperacaoRecente([{ method: "otp", timestamp: agora - 60 }], agora), true);
  assert.equal(sessaoDeRecuperacaoRecente([{ method: "otp", timestamp: agora - 16 * 60 }], agora), false);
  assert.equal(sessaoDeRecuperacaoRecente([{ method: "password", timestamp: agora - 5 }], agora), false);
  assert.equal(sessaoDeRecuperacaoRecente([{ method: "otp" }], agora), false);
  assert.equal(sessaoDeRecuperacaoRecente([{ method: "otp", timestamp: agora + 3600 }], agora), false);
  assert.equal(sessaoDeRecuperacaoRecente(undefined, agora), false);
  assert.equal(sessaoDeRecuperacaoRecente("otp", agora), false);
});
