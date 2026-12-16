import sharp from "sharp";

// Foto de perfil, processada NO SERVIDOR (nada vindo do navegador é confiado): formato pela assinatura real
// (JPEG, PNG ou WebP estáticos), rotação aplicada, EXIF/GPS removidos, recorte quadrado de 320 px e WebP de até 200 KB.
// Sem "server-only" para poder ser testado direto no Node; só o servidor importa este arquivo.
export const LADO_AVATAR = 320;
export const BYTES_MAXIMOS_ENTRADA_AVATAR = 4 * 1024 * 1024;
export const BYTES_MAXIMOS_SAIDA_AVATAR = 200 * 1024;
const PIXELS_MAXIMOS = 40_000_000;
const FORMATOS_ACEITOS = new Set(["jpeg", "png", "webp"]);

export async function processarAvatar(entrada: Buffer): Promise<Buffer | null> {
  if (entrada.length === 0 || entrada.length > BYTES_MAXIMOS_ENTRADA_AVATAR) return null;
  try {
    const meta = await sharp(entrada, { limitInputPixels: PIXELS_MAXIMOS, failOn: "error", animated: false }).metadata();
    if (!meta.format || !FORMATOS_ACEITOS.has(meta.format) || (meta.pages ?? 1) > 1) return null;
    for (const qualidade of [82, 70, 55, 40]) {
      const saida = await sharp(entrada, { limitInputPixels: PIXELS_MAXIMOS, failOn: "error", animated: false })
        .rotate()
        .resize(LADO_AVATAR, LADO_AVATAR, { fit: "cover", position: "attention" })
        .webp({ quality: qualidade })
        .toBuffer();
      if (saida.length <= BYTES_MAXIMOS_SAIDA_AVATAR) return saida;
    }
    return null;
  } catch {
    return null;
  }
}
