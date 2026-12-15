import sharp from "sharp";

// Processamento de imagem NO SERVIDOR (o cliente redimensiona só para economizar banda; nada vindo dele é confiado).
// - O formato é decidido pelo conteúdo (libvips lê a assinatura real), nunca pela extensão ou pelo Content-Type.
// - Só JPEG, PNG e WebP estáticos. GIF, SVG, HEIC, TIFF etc. são recusados.
// - O reencode descarta todos os metadados (EXIF, GPS, miniatura, perfil embutido) e aplica a rotação antes.
// - Limite de pixels contra "bomba de descompressão".
export const LADO_MAXIMO = 1600;
export const BYTES_MAXIMOS_ENTRADA = 2 * 1024 * 1024;
const PIXELS_MAXIMOS = 40_000_000;
const FORMATOS_ACEITOS = new Set(["jpeg", "png", "webp"]);

export type ImagemProcessada = { dados: Buffer; largura: number; altura: number };

export async function processarImagem(entrada: Buffer): Promise<ImagemProcessada | null> {
  if (entrada.length === 0 || entrada.length > BYTES_MAXIMOS_ENTRADA) return null;
  try {
    const base = sharp(entrada, { limitInputPixels: PIXELS_MAXIMOS, failOn: "error", animated: false });
    const meta = await base.metadata();
    if (!meta.format || !FORMATOS_ACEITOS.has(meta.format)) return null;
    if ((meta.pages ?? 1) > 1) return null;

    const { data, info } = await base
      .rotate()
      .resize(LADO_MAXIMO, LADO_MAXIMO, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });

    if (info.width < 1 || info.height < 1 || info.width > LADO_MAXIMO || info.height > LADO_MAXIMO) return null;
    return { dados: data, largura: info.width, altura: info.height };
  } catch {
    return null;
  }
}
