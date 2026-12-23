"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { CountBadge } from "@/components/ui";
import { totalNaoLidas } from "./acoes";
import { INTERVALO_LISTA_MS } from "./tipos";

type Ctx = { n: number; atualizar: () => Promise<void>; definir: (n: number) => void };
const Contexto = createContext<Ctx>({ n: 0, atualizar: async () => {}, definir: () => {} });

// Mesmo desenho do contador de notificações: sem Realtime no navegador (sessão em cookie HttpOnly),
// consulta curta só com a aba visível. Conversas silenciadas não entram na conta (decidido no banco).
export function ProvedorMensagens({ inicial, ativo, children }: { inicial: number; ativo: boolean; children: ReactNode }) {
  const [n, setN] = useState(inicial);

  const atualizar = useCallback(async () => {
    if (!ativo) return;
    setN(await totalNaoLidas().catch(() => 0));
  }, [ativo]);

  useEffect(() => {
    if (!ativo) return;
    const checar = () => {
      if (document.visibilityState === "visible") void atualizar();
    };
    const id = setInterval(checar, INTERVALO_LISTA_MS);
    document.addEventListener("visibilitychange", checar);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", checar);
    };
  }, [ativo, atualizar]);

  const valor = useMemo(() => ({ n, atualizar, definir: setN }), [n, atualizar]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export const useMensagensNaoLidas = () => useContext(Contexto);

/**
 * Envolve o ícone de Conversas: com mensagem não lida, marca `data-nova` e o CSS balança o ícone de tempos em tempos
 * (respeita "Remover animações" e a preferência de movimento reduzido do sistema). O número fica no selo ao lado.
 */
export function IconeConversas({ className, children }: { className: string; children: ReactNode }) {
  const { n } = useMensagensNaoLidas();
  return <span className={className} data-nova={n > 0 ? "" : undefined}>{children}</span>;
}

export function BadgeMensagens() {
  const { n } = useMensagensNaoLidas();
  return <CountBadge n={n} rotulo="mensagens não lidas" />;
}
