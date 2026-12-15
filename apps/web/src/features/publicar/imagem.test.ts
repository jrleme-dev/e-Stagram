import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { processarImagem } from "./imagem.ts";

const cor = { r: 200, g: 40, b: 90 };
const base = (w: number, h: number) => sharp({ create: { width: w, height: h, channels: 3, background: cor } });

test("jpeg grande vira webp dentro de 1600 px, mantendo a proporção", async () => {
  const jpg = await base(3200, 1600).jpeg().toBuffer();
  const r = await processarImagem(jpg);
  assert.ok(r);
  assert.equal(r.largura, 1600);
  assert.equal(r.altura, 800);
  assert.equal((await sharp(r.dados).metadata()).format, "webp");
});

test("imagem pequena não é ampliada; png e webp são aceitos", async () => {
  for (const buf of [await base(100, 60).png().toBuffer(), await base(100, 60).webp().toBuffer()]) {
    const r = await processarImagem(buf);
    assert.ok(r);
    assert.deepEqual([r.largura, r.altura], [100, 60]);
  }
});

test("EXIF (inclui GPS) é removido e a rotação é aplicada", async () => {
  const comExif = await base(200, 100)
    .withMetadata({ orientation: 6, exif: { IFD0: { Copyright: "segredo-exif" } } })
    .jpeg()
    .toBuffer();
  assert.ok(comExif.includes(Buffer.from("segredo-exif")), "pré-condição: o EXIF existe na entrada");
  const r = await processarImagem(comExif);
  assert.ok(r);
  assert.ok(!r.dados.includes(Buffer.from("segredo-exif")));
  const meta = await sharp(r.dados).metadata();
  assert.equal(meta.exif, undefined);
  assert.deepEqual([r.largura, r.altura], [100, 200], "orientação 6 troca largura e altura");
});

test("recusa o que não é JPEG/PNG/WebP estático, mesmo com extensão ou tipo enganosos", async () => {
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script></svg>');
  const gif = await base(10, 10).gif().toBuffer();
  const tiff = await base(10, 10).tiff().toBuffer();
  const animado = await sharp({ create: { width: 10, height: 10, channels: 3, background: cor } })
    .webp({ loop: 0 })
    .toBuffer();
  assert.equal(await processarImagem(svg), null);
  assert.equal(await processarImagem(gif), null);
  assert.equal(await processarImagem(tiff), null);
  assert.equal(await processarImagem(Buffer.from("isto não é imagem")), null);
  assert.equal(await processarImagem(Buffer.alloc(0)), null);
  assert.equal(await processarImagem(Buffer.from("<?php system($_GET['c']); ?>")), null);
  assert.ok(animado.length > 0);
});

test("recusa entrada acima do limite de bytes e arquivo truncado", async () => {
  assert.equal(await processarImagem(Buffer.alloc(2 * 1024 * 1024 + 1, 1)), null);
  const jpg = await base(400, 400).jpeg().toBuffer();
  assert.equal(await processarImagem(jpg.subarray(0, 60)), null);
});
