import assert from "node:assert/strict";
import { test } from "node:test";
import { BYTES_MAXIMOS_GIF, ehGifArquivo, prepararGif, tipoAceito } from "./reduzir.ts";

test("GIF é um tipo aceito e segue sem passar pelo canvas (a animação não se perde)", () => {
  const gif = new File([new Uint8Array(1000)], "festa.gif", { type: "image/gif" });
  assert.ok(tipoAceito(gif));
  assert.ok(ehGifArquivo(gif));
  const p = prepararGif(gif);
  assert.ok(p);
  assert.equal(p.blob, gif, "o arquivo vai como veio; o servidor o regrava");
  URL.revokeObjectURL(p.url);
});

test("GIF vazio ou acima de 3 MB é recusado já no navegador; outros tipos seguem como antes", () => {
  assert.equal(prepararGif(new File([], "v.gif", { type: "image/gif" })), null);
  assert.equal(prepararGif(new File([new Uint8Array(BYTES_MAXIMOS_GIF + 1)], "g.gif", { type: "image/gif" })), null);
  assert.ok(!tipoAceito(new File([new Uint8Array(10)], "a.svg", { type: "image/svg+xml" })));
  assert.ok(!ehGifArquivo(new File([new Uint8Array(10)], "a.png", { type: "image/png" })));
});
