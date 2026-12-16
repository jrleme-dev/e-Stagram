import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { BYTES_MAXIMOS_SAIDA_AVATAR, LADO_AVATAR, processarAvatar } from "./foto.ts";

const base = (w: number, h: number) => sharp({ create: { width: w, height: h, channels: 3, background: { r: 200, g: 80, b: 40 } } });

test("foto retangular vira WebP quadrado dentro do limite", async () => {
  const r = await processarAvatar(await base(2400, 1200).jpeg().toBuffer());
  assert.ok(r);
  const meta = await sharp(r).metadata();
  assert.equal(meta.format, "webp");
  assert.deepEqual([meta.width, meta.height], [LADO_AVATAR, LADO_AVATAR]);
  assert.ok(r.length <= BYTES_MAXIMOS_SAIDA_AVATAR);
});

test("EXIF/GPS é removido", async () => {
  const comExif = await base(300, 300).withMetadata({ exif: { IFD0: { Copyright: "segredo-exif" } } }).jpeg().toBuffer();
  assert.ok(comExif.includes(Buffer.from("segredo-exif")), "pré-condição");
  const r = await processarAvatar(comExif);
  assert.ok(r);
  assert.ok(!r.includes(Buffer.from("segredo-exif")));
  assert.equal((await sharp(r).metadata()).exif, undefined);
});

test("recusa o que não é imagem aceita, vazio, gigante e GIF animado", async () => {
  assert.equal(await processarAvatar(Buffer.alloc(0)), null);
  assert.equal(await processarAvatar(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'><script>1</script></svg>")), null);
  assert.equal(await processarAvatar(Buffer.from("MZ\u0090\u0000not an image")), null);
  assert.equal(await processarAvatar(Buffer.alloc(5 * 1024 * 1024, 1)), null);
  const gif = await base(50, 50).gif().toBuffer();
  assert.equal(await processarAvatar(gif), null);
});

test("extensão enganosa não importa: vale o conteúdo (PNG aceito mesmo sem nome)", async () => {
  const r = await processarAvatar(await base(64, 64).png().toBuffer());
  assert.ok(r);
});
