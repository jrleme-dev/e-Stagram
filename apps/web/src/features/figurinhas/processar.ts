import sharp from "sharp";
import { createHash } from "node:crypto";

// Figurinha: processada SEMPRE no servidor. O formato vem do conteúdo (libvips), nunca da extensão ou do Content-Type.
// Entrada: PNG, JPEG, WebP (estático ou animado) ou GIF até 2 MB. Saída: WebP sem metadados, cada lado até 512 px.
// Estática até 100 KB; animada até 500 KB, no máximo 10 s e 100 quadros (proteção contra "bomba de descompressão").
// O hash (SHA-256) é calculado aqui, sobre o arquivo final, para o cliente nunca poder mentir sobre o conteúdo.
export const LADO_FIGURINHA = 512;
export const BYTES_ENTRADA_MAX = 2 * 1024 * 1024;
export const BYTES_ESTATICA_MAX = 100 * 1024;
export const BYTES_ANIMADA_MAX = 500 * 1024;
const QUADROS_MAX = 100;
const DURACAO_MAX_MS = 10_000;
const PIXELS_MAX = 40_000_000;
const FORMATOS = new Set(["jpeg", "png", "webp", "gif"]);
const QUALIDADES = [85, 70, 55, 40, 28];

export type FigurinhaProcessada = { dados: Buffer; animada: boolean; hash: string };

export async function processarFigurinha(entrada: Buffer): Promise<FigurinhaProcessada | null> {
  if (entrada.length === 0 || entrada.length > BYTES_ENTRADA_MAX) return null;
  try {
    const meta = await sharp(entrada, { limitInputPixels: PIXELS_MAX, failOn: "error", animated: true }).metadata();
    if (!meta.format || !FORMATOS.has(meta.format)) return null;
    const quadros = meta.pages ?? 1;
    const animada = quadros > 1;
    if (quadros > QUADROS_MAX) return null;
    const duracao = (meta.delay ?? []).reduce((a, d) => a + Math.max(d, 10), 0);
    if (animada && duracao > DURACAO_MAX_MS) return null;
    const limite = animada ? BYTES_ANIMADA_MAX : BYTES_ESTATICA_MAX;

    for (const quality of QUALIDADES) {
      const img = sharp(entrada, { limitInputPixels: PIXELS_MAX, failOn: "error", animated: animada });
      const dados = await img
        .rotate()
        .resize(LADO_FIGURINHA, LADO_FIGURINHA, { fit: "inside", withoutEnlargement: true })
        .webp({ quality, effort: 4 })
        .toBuffer();
      if (dados.length <= limite) {
        return { dados, animada, hash: createHash("sha256").update(dados).digest("hex") };
      }
    }
    return null;
  } catch {
    return null;
  }
}

// Som da figurinha: clipe curto gravado pela própria pessoa. O tipo vem da ASSINATURA do arquivo (nunca do Content-Type
// nem do nome). A duração (3 s) é imposta pelo gravador dos clientes; aqui o teto de 40 KB limita o abuso.
export const BYTES_SOM_MAX = 40 * 1024;
export type SomProcessado = { dados: Buffer; ext: "ogg" | "webm" | "m4a" | "mp3"; tipo: string; hash: string };

export function processarSom(entrada: Buffer): SomProcessado | null {
  if (entrada.length < 16 || entrada.length > BYTES_SOM_MAX) return null;
  let ext: SomProcessado["ext"] | null = null;
  let tipo = "";
  if (entrada.subarray(0, 4).toString("latin1") === "OggS") { ext = "ogg"; tipo = "audio/ogg"; }
  else if (entrada[0] === 0x1a && entrada[1] === 0x45 && entrada[2] === 0xdf && entrada[3] === 0xa3) { ext = "webm"; tipo = "audio/webm"; }
  else if (entrada.subarray(4, 8).toString("latin1") === "ftyp") { ext = "m4a"; tipo = "audio/mp4"; }
  else if (entrada.subarray(0, 3).toString("latin1") === "ID3" || (entrada[0] === 0xff && (entrada[1] & 0xe0) === 0xe0)) { ext = "mp3"; tipo = "audio/mpeg"; }
  if (!ext) return null;
  return { dados: entrada, ext, tipo, hash: createHash("sha256").update(entrada).digest("hex") };
}
