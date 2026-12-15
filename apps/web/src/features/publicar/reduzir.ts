// Redimensiona e comprime no navegador só para economizar banda (limite de ~4,5 MB por requisição na Vercel).
// Não é confiável: o servidor valida o tipo real e reencoda tudo. Canvas também descarta o EXIF.
export const LADO_CLIENTE = 1600;
export const ALVO_BYTES_POR_IMAGEM = 900 * 1024;
const TIPOS = ["image/jpeg", "image/png", "image/webp"];

export type Reduzida = { blob: Blob; url: string };

export function tipoAceito(arquivo: File): boolean {
  return TIPOS.includes(arquivo.type);
}

function paraBlob(canvas: HTMLCanvasElement, qualidade: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", qualidade));
}

export async function reduzirImagem(arquivo: File): Promise<Reduzida | null> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(arquivo, { imageOrientation: "from-image" });
  } catch {
    return null;
  }
  try {
    const tentativas: Array<[number, number]> = [[LADO_CLIENTE, 0.85], [LADO_CLIENTE, 0.7], [1280, 0.7], [1024, 0.65], [800, 0.6]];
    for (const [lado, qualidade] of tentativas) {
      const escala = Math.min(1, lado / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * escala));
      canvas.height = Math.max(1, Math.round(bitmap.height * escala));
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.fillStyle = "#fff"; // PNG com transparência vira JPEG: fundo branco em vez de preto
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await paraBlob(canvas, qualidade);
      if (blob && blob.size <= ALVO_BYTES_POR_IMAGEM) return { blob, url: URL.createObjectURL(blob) };
    }
    return null;
  } finally {
    bitmap.close();
  }
}
