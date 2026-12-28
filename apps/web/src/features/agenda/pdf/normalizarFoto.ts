import sharp from "sharp";
import type { FotoImportada } from "./fotos.ts";

export async function normalizarFoto(obj: unknown): Promise<FotoImportada | null> {
  if (!obj || typeof obj !== "object") return null;
  const { data, width, height } = obj as { data?: unknown; width: number; height: number };
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 150 || height < 80 ||
      width > 4096 || height > 4096 || width * height > 4_000_000) return null;
  if (!(data instanceof Uint8Array || data instanceof Uint8ClampedArray)) return null;
  const channels = data.byteLength / (width * height);
  if (channels !== 3 && channels !== 4) return null;
  const raw = { width, height, channels } as const;
  const bytes = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  for (const max of [1600, 960, 640]) {
    const imagem = await sharp(bytes, { raw, limitInputPixels: 4_000_000 })
      .resize(max, max, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 84 }).toBuffer();
    if (imagem.length <= 262144) {
      return { webp: imagem.toString("base64"), vertical: width / height < 1.65, legenda: "" };
    }
  }
  return null;
}
