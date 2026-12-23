"use client";

import { useEffect, useId, useSyncExternalStore } from "react";

// Só UM enfeite por tela (inclusive com painéis aninhados): o primeiro montado é o dono; se ele sair, o próximo assume.
// O enfeite é decorativo: sem texto, fora da árvore de acessibilidade, sem captura de toque (CSS: festivos-efeitos.css).
const donos: string[] = [];
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((cb) => cb());
const assinar = (cb: () => void) => { ouvintes.add(cb); return () => { ouvintes.delete(cb); }; };
const dono = () => donos[0];

/** Colocar dentro da ação prioritária da tela (Publicar no feed, Entrar no login); o pai precisa ter position: relative. */
export function EnfeiteBotao() {
  const id = useId();
  useEffect(() => {
    donos.push(id);
    avisar();
    return () => { const i = donos.indexOf(id); if (i >= 0) donos.splice(i, 1); avisar(); };
  }, [id]);
  const atual = useSyncExternalStore(assinar, dono, () => undefined);
  if (atual !== id) return null;
  return <span className="enfeite-botao" aria-hidden="true" />;
}
