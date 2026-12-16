import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { BYTES_MAXIMOS_SAIDA, processarInstant } from "./imagem.ts";
import { REACOES, ehReacao, emojiDaReacao, LADO_MAXIMO_INSTANT } from "./tipos.ts";

const cor = { r: 30, g: 140, b: 200 };
const base = (w: number, h: number) => sharp({ create: { width: w, height: h, channels: 3, background: cor } });

test("foto grande vira JPEG dentro do lado máximo e do teto de 1 MB", async () => {
  const r = await processarInstant(await base(3000, 2000).png().toBuffer());
  assert.ok(r);
  const meta = await sharp(r).metadata();
  assert.equal(meta.format, "jpeg");
  assert.equal(Math.max(meta.width ?? 0, meta.height ?? 0), LADO_MAXIMO_INSTANT);
  assert.ok(r.length <= BYTES_MAXIMOS_SAIDA);
});

test("EXIF é removido e a rotação aplicada", async () => {
  const comExif = await base(200, 100).withMetadata({ orientation: 6, exif: { IFD0: { Copyright: "segredo-exif" } } }).jpeg().toBuffer();
  assert.ok(comExif.includes(Buffer.from("segredo-exif")), "pré-condição: o EXIF existe na entrada");
  const r = await processarInstant(comExif);
  assert.ok(r);
  assert.ok(!r.includes(Buffer.from("segredo-exif")));
  const meta = await sharp(r).metadata();
  assert.equal(meta.exif, undefined);
  assert.deepEqual([meta.width, meta.height], [100, 200]);
});

test("recusa o que não é JPEG, PNG ou WebP estático, e entradas vazias ou gigantes", async () => {
  assert.equal(await processarInstant(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg' width='9' height='9'/>")), null);
  assert.equal(await processarInstant(Buffer.from("GIF89a....")), null);
  assert.equal(await processarInstant(Buffer.alloc(0)), null);
  assert.equal(await processarInstant(Buffer.alloc(3 * 1024 * 1024)), null);
  assert.equal(await processarInstant(await base(50, 50).gif().toBuffer()), null);
});

test("reações: lista fixa, códigos únicos e mapa para emoji", () => {
  assert.equal(new Set(REACOES.map((r) => r.codigo)).size, REACOES.length);
  assert.equal(emojiDaReacao("fogo"), "🔥");
  assert.equal(emojiDaReacao("<script>"), null);
  assert.equal(ehReacao("coracao"), true);
  assert.equal(ehReacao("😀"), false);
  assert.equal(ehReacao(undefined), false);
});
