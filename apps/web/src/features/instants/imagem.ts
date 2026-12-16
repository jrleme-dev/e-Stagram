// Sem "server-only" de propósito: o arquivo só importa sharp e é testado direto no Node. Só o servidor o importa (acoes.ts).
import sharp from "sharp";
import { LADO_MAXIMO_INSTANT } from "./tipos.ts";

// Processamento do Instant NO SERVIDOR (o navegador já reduz, mas nada vindo dele é confiado):
// - o formato é decidido pela assinatura real do arquivo; só JPEG, PNG e WebP estáticos;
// - o reencode em JPEG descarta EXIF, GPS, miniatura e perfil embutido, aplicando antes a rotação;
// - lado máximo de 1280 px e teto de 1 MB (o balde também recusa acima disso);
// - limite de pixels contra "bomba de descompressão".
export const BYTES_MAXIMOS_ENTRADA = 2 * 1024 * 1024;
export const BYTES_MAXIMOS_SAIDA = 1024 * 1024;
const PIXELS_MAXIMOS = 40_000_000;
const FORMATOS_ACEITOS = new Set(["jpeg", "png", "webp"]);

export async function processarInstant(entrada: Buffer): Promise<Buffer | null> {
  if (entrada.length === 0 || entrada.length > BYTES_MAXIMOS_ENTRADA) return null;
  try {
    const base = sharp(entrada, { limitInputPixels: PIXELS_MAXIMOS, failOn: "error", animated: false });
    const meta = await base.metadata();
    if (!meta.format || !FORMATOS_ACEITOS.has(meta.format)) return null;
    if ((meta.pages ?? 1) > 1) return null;

    for (const qualidade of [80, 65, 50]) {
      const saida = await sharp(entrada, { limitInputPixels: PIXELS_MAXIMOS, failOn: "error", animated: false })
        .rotate()
        .resize(LADO_MAXIMO_INSTANT, LADO_MAXIMO_INSTANT, { fit: "inside", withoutEnlargement: true })
        .flatten({ background: "#000000" })
        .jpeg({ quality: qualidade })
        .toBuffer();
      if (saida.length <= BYTES_MAXIMOS_SAIDA) return saida;
    }
    return null;
  } catch {
    return null;
  }
}
