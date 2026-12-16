"use client";

import { removerAssinatura } from "./acoes";

export const pushSuportado = () =>
  typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

export async function assinaturaAtual(): Promise<PushSubscription | null> {
  if (!pushSuportado()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

// Ao sair da conta: este aparelho para de receber os pushes dela (em aparelho compartilhado, ninguém vê as notificações alheias).
// Nunca trava o logout: tem prazo e ignora qualquer erro.
export async function sairDoPush(): Promise<void> {
  const prazo = new Promise<void>((r) => setTimeout(r, 2500));
  const trabalho = (async () => {
    const sub = await assinaturaAtual();
    if (!sub) return;
    await removerAssinatura(sub.endpoint).catch(() => undefined);
    await sub.unsubscribe().catch(() => undefined);
  })().catch(() => undefined);
  await Promise.race([trabalho, prazo]);
}
