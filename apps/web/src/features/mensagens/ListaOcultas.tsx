"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

type Ctx = { ocultas: ReadonlySet<string>; ocultar: (id: string) => void; restaurar: (id: string) => void };
const Contexto = createContext<Ctx>({ ocultas: new Set(), ocultar: () => {}, restaurar: () => {} });

// Conversas apagadas ou bloqueadas somem da lista no mesmo instante (otimista); se o servidor recusar, voltam.
// O banco continua sendo a fonte da verdade: a sondagem da lista traz o estado real.
export function ProvedorListaOcultas({ children }: { children: ReactNode }) {
  const [ocultas, setOcultas] = useState<ReadonlySet<string>>(new Set());
  const ocultar = useCallback((id: string) => setOcultas((a) => new Set(a).add(id)), []);
  const restaurar = useCallback((id: string) => setOcultas((a) => { const b = new Set(a); b.delete(id); return b; }), []);
  const valor = useMemo(() => ({ ocultas, ocultar, restaurar }), [ocultas, ocultar, restaurar]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export const useListaOcultas = () => useContext(Contexto);
