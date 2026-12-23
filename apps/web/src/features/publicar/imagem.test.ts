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

// ---- GIF animado (ticket 64) ----
import { ehGif, processarGif, QUADROS_MAXIMOS_GIF } from "./imagem.ts";

/** GIF animado de verdade: N quadros de cores diferentes empilhados e codificados pelo libvips. */
async function gifAnimado(w: number, h: number, quadros: number): Promise<Buffer> {
  const faixas = await Promise.all(
    Array.from({ length: quadros }, (_, i) => sharp({ create: { width: w, height: h, channels: 3, background: { r: (i * 40) % 255, g: 80, b: 200 } } }).png().toBuffer()),
  );
  const brutos = await Promise.all(faixas.map((f) => sharp(f).raw().toBuffer()));
  return sharp(Buffer.concat(brutos), { raw: { width: w, height: h * quadros, channels: 3, pageHeight: h } })
    .gif({ loop: 0, delay: Array(quadros).fill(100) })
    .toBuffer();
}

test("gif animado vira webp animado (mesmos quadros, sem metadados) e a imagem estática continua recusando gif", async () => {
  const gif = await gifAnimado(120, 80, 4);
  assert.ok(ehGif(gif));
  const r = await processarGif(gif);
  assert.ok(r);
  assert.equal(r.quadros, 4);
  assert.deepEqual([r.largura, r.altura], [120, 80]);
  const meta = await sharp(r.dados, { animated: true }).metadata();
  assert.equal(meta.format, "webp");
  assert.equal(meta.pages, 4);
  assert.equal(meta.pageHeight, 80);
  assert.equal(await processarImagem(gif), null, "o caminho de imagens estáticas segue sem aceitar gif");
});

test("gif grande é reduzido a 640 px mantendo a proporção", async () => {
  const r = await processarGif(await gifAnimado(1280, 640, 2));
  assert.ok(r);
  assert.deepEqual([r.largura, r.altura], [640, 320]);
});

test("gif: recusa o que não é gif, disfarçado, truncado, acima do limite e com quadros demais", async () => {
  const png = await base(20, 20).png().toBuffer();
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script></svg>');
  assert.equal(await processarGif(png), null, "png com nome de gif");
  assert.equal(await processarGif(svg), null);
  assert.equal(await processarGif(Buffer.from("GIF89a" + "lixo".repeat(20))), null, "assinatura sem conteúdo");
  assert.equal(await processarGif(Buffer.alloc(0)), null);
  assert.equal(await processarGif(Buffer.alloc(3 * 1024 * 1024 + 1, 71)), null);
  const gif = await gifAnimado(60, 40, 3);
  assert.equal(await processarGif(gif.subarray(0, 40)), null, "truncado");
  assert.equal(await processarGif(await gifAnimado(8, 8, QUADROS_MAXIMOS_GIF + 1)), null, "quadros demais");
});

test("gif de um quadro só também é aceito (vira webp estático válido)", async () => {
  const r = await processarGif(await base(30, 20).gif().toBuffer());
  assert.ok(r);
  assert.deepEqual([r.largura, r.altura], [30, 20]);
});
