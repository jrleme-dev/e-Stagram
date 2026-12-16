import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { processarFigurinha } from "./processar.ts";

const base = (w: number, h: number) => sharp({ create: { width: w, height: h, channels: 4, background: { r: 200, g: 40, b: 90, alpha: 0.6 } } });

test("png grande vira webp estático dentro de 512 px, com hash de 64 hex", async () => {
  const r = await processarFigurinha(await base(2000, 1000).png().toBuffer());
  assert.ok(r);
  assert.equal(r.animada, false);
  assert.match(r.hash, /^[0-9a-f]{64}$/);
  const m = await sharp(r.dados).metadata();
  assert.equal(m.format, "webp");
  assert.deepEqual([m.width, m.height], [512, 256]);
  assert.ok(r.dados.length <= 100 * 1024);
});

test("mesmo conteúdo gera o mesmo hash (base da deduplicação)", async () => {
  const png = await base(300, 300).png().toBuffer();
  const a = await processarFigurinha(png);
  const b = await processarFigurinha(png);
  assert.equal(a?.hash, b?.hash);
});

test("lixo, SVG e arquivo vazio são recusados", async () => {
  assert.equal(await processarFigurinha(Buffer.alloc(0)), null);
  assert.equal(await processarFigurinha(Buffer.from("não sou imagem")), null);
  assert.equal(await processarFigurinha(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>')), null);
});

test("arquivo acima de 2 MB é recusado antes de decodificar", async () => {
  assert.equal(await processarFigurinha(Buffer.alloc(2 * 1024 * 1024 + 1)), null);
});

test("metadados (EXIF) não sobrevivem", async () => {
  const comExif = await base(100, 100).withMetadata({ exif: { IFD0: { Copyright: "segredo-exif" } } }).jpeg().toBuffer();
  const r = await processarFigurinha(comExif);
  assert.ok(r);
  assert.ok(!r.dados.includes(Buffer.from("segredo-exif")));
});
