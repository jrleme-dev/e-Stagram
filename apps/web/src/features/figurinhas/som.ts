// Som da figurinha no navegador: gravar até 3 s (MediaRecorder) e tocar só quando a pessoa toca no botão.
export const DURACAO_SOM_MS = 3000;

const FORMATOS = ["audio/mp4", "audio/ogg;codecs=opus", "audio/webm;codecs=opus"];

export const gravacaoDisponivel = () =>
  typeof window !== "undefined" && typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

export type ResultadoGravacao = { ok: true; arquivo: File } | { ok: false; motivo: "permissao" | "indisponivel" };

/** Pede o microfone, grava exatamente até 3 s e devolve o arquivo (formato suportado pelo navegador). */
export async function gravarSom(): Promise<ResultadoGravacao> {
  if (!gravacaoDisponivel()) return { ok: false, motivo: "indisponivel" };
  let fluxo: MediaStream;
  try {
    fluxo = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    return { ok: false, motivo: "permissao" };
  }
  try {
    const formato = FORMATOS.find((f) => MediaRecorder.isTypeSupported(f));
    const gravador = new MediaRecorder(fluxo, { ...(formato ? { mimeType: formato } : {}), audioBitsPerSecond: 24000 });
    const partes: Blob[] = [];
    const fim = new Promise<void>((resolve) => { gravador.onstop = () => resolve(); });
    gravador.ondataavailable = (e) => { if (e.data.size > 0) partes.push(e.data); };
    gravador.start();
    setTimeout(() => { if (gravador.state !== "inactive") gravador.stop(); }, DURACAO_SOM_MS);
    await fim;
    const blob = new Blob(partes, { type: gravador.mimeType || formato || "audio/webm" });
    return { ok: true, arquivo: new File([blob], "som", { type: blob.type }) };
  } catch {
    return { ok: false, motivo: "indisponivel" };
  } finally {
    fluxo.getTracks().forEach((t) => t.stop());
  }
}

let atual: HTMLAudioElement | null = null;

/** Toca (e só toca por ação da pessoa). Um som por vez; tocar de novo reinicia. */
export function tocarSom(url: string) {
  atual?.pause();
  const a = new Audio(url);
  atual = a;
  void a.play().catch(() => { /* navegador recusou ou arquivo indisponível: silêncio */ });
}
