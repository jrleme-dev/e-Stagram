"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { CountBadge } from "@/components/ui";
import { naoLidas } from "./acoes";

const INTERVALO_MS = 60_000;

type Ctx = { n: number; atualizar: () => Promise<void>; zerar: () => void };
const Contexto = createContext<Ctx>({ n: 0, atualizar: async () => {}, zerar: () => {} });

// Sem Realtime no navegador (a sessão é só cookie HttpOnly), o contador é atualizado por consulta a cada 60 s,
// só com a aba visível, e ao voltar para a aba. A consulta devolve só um número (teto 99).
export function ProvedorNaoLidas({ inicial, ativo, children }: { inicial: number; ativo: boolean; children: ReactNode }) {
  const [n, setN] = useState(inicial);

  const atualizar = useCallback(async () => {
    if (!ativo) return;
    setN(await naoLidas());
  }, [ativo]);

  useEffect(() => {
    if (!ativo) return;
    const checar = () => {
      if (document.visibilityState === "visible") void atualizar();
    };
    const id = setInterval(checar, INTERVALO_MS);
    document.addEventListener("visibilitychange", checar);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", checar);
    };
  }, [ativo, atualizar]);

  const valor = useMemo(() => ({ n, atualizar, zerar: () => setN(0) }), [n, atualizar]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export const useNaoLidas = () => useContext(Contexto);

export function BadgeNaoLidas() {
  const { n } = useNaoLidas();
  return <CountBadge n={n} rotulo="notificações não lidas" />;
}
