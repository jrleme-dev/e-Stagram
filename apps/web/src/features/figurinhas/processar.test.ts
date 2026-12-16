import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { processarFigurinha, processarSom } from "./processar.ts";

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

test("som: tipo pela assinatura, hash estável; texto, vazio e grande demais são recusados", () => {
  const ogg = Buffer.concat([Buffer.from("OggS"), Buffer.alloc(100, 1)]);
  const m4a = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypM4A "), Buffer.alloc(100, 2)]);
  const webm = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(100, 3)]);
  assert.equal(processarSom(ogg)?.ext, "ogg");
  assert.equal(processarSom(m4a)?.ext, "m4a");
  assert.equal(processarSom(webm)?.ext, "webm");
  assert.equal(processarSom(ogg)?.hash, processarSom(ogg)?.hash);
  assert.equal(processarSom(Buffer.from("<script>alert(1)</script>")), null);
  assert.equal(processarSom(Buffer.alloc(0)), null);
  assert.equal(processarSom(Buffer.concat([Buffer.from("OggS"), Buffer.alloc(41 * 1024)])), null);
});
