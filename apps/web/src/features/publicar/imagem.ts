import sharp from "sharp";

// Processamento de imagem NO SERVIDOR (o cliente redimensiona só para economizar banda; nada vindo dele é confiado).
// - O formato é decidido pelo conteúdo (libvips lê a assinatura real), nunca pela extensão ou pelo Content-Type.
// - Só JPEG, PNG e WebP estáticos em `processarImagem`. SVG, HEIC, TIFF etc. são recusados. GIF só passa por `processarGif`.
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

// GIF animado (ticket 64). O arquivo NUNCA é guardado como veio: o servidor decodifica quadro a quadro e grava um WebP animado novo
// (sem metadados, sem comentários, sem extensões do GIF). Limites contra arquivo gigante e "bomba de descompressão" por quadros.
export const BYTES_MAXIMOS_GIF = 3 * 1024 * 1024;
export const BYTES_MAXIMOS_SAIDA_GIF = 3 * 1024 * 1024;
export const QUADROS_MAXIMOS_GIF = 120;
export const LADO_MAXIMO_GIF = 640;
const PIXELS_TOTAIS_GIF = 60_000_000; // largura x altura x quadros de entrada

/** O conteúdo começa com a assinatura de GIF ("GIF87a" ou "GIF89a")? A decisão é pelos bytes, nunca pelo nome ou pelo tipo informado. */
export function ehGif(entrada: Buffer): boolean {
  if (entrada.length < 6) return false;
  const cabeca = entrada.subarray(0, 6).toString("latin1");
  return cabeca === "GIF87a" || cabeca === "GIF89a";
}

export type GifProcessado = ImagemProcessada & { quadros: number };

export async function processarGif(entrada: Buffer): Promise<GifProcessado | null> {
  if (!ehGif(entrada) || entrada.length > BYTES_MAXIMOS_GIF) return null;
  try {
    const base = sharp(entrada, { limitInputPixels: PIXELS_MAXIMOS, failOn: "error", animated: true });
    const meta = await base.metadata();
    if (meta.format !== "gif") return null;
    const quadros = meta.pages ?? 1;
    const largura = meta.width ?? 0;
    const alturaQuadro = meta.pageHeight ?? meta.height ?? 0;
    if (largura < 1 || alturaQuadro < 1 || quadros < 1 || quadros > QUADROS_MAXIMOS_GIF) return null;
    if (largura * alturaQuadro * quadros > PIXELS_TOTAIS_GIF) return null;

    // Tenta 640 px e, se o resultado ficar grande demais, uma segunda vez menor (duas tentativas no máximo: o tempo do servidor tem teto).
    for (const [lado, qualidade] of [[LADO_MAXIMO_GIF, 70], [400, 55]] as const) {
      const { data, info } = await sharp(entrada, { limitInputPixels: PIXELS_MAXIMOS, failOn: "error", animated: true })
        .resize(lado, lado, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: qualidade, effort: 4, loop: meta.loop ?? 0 })
        .toBuffer({ resolveWithObject: true });
      if (data.length > BYTES_MAXIMOS_SAIDA_GIF) continue;
      const altura = info.pageHeight ?? Math.round(info.height / Math.max(1, info.pages ?? 1));
      if (info.width < 1 || altura < 1) return null;
      return { dados: data, largura: info.width, altura, quadros: info.pages ?? quadros };
    }
    return null;
  } catch {
    return null;
  }
}
