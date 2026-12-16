"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { batimentoPresenca, consultarPresencas } from "./acoes";

const BATIMENTO_MS = 60_000;
const ATUALIZAR_MS = 45_000;

type Ctx = { online: ReadonlySet<string>; registrar: (id: string) => () => void } | null;
const PresencaCtx = createContext<Ctx>(null);

/** true = online, false = offline, undefined = sem provedor (prévia): a bolinha não aparece. */
export function usePresenca(id: string | undefined): boolean | undefined {
  const c = useContext(PresencaCtx);
  const registrar = c?.registrar;
  useEffect(() => (id && registrar ? registrar(id) : undefined), [id, registrar]);
  if (!c || !id) return undefined;
  return c.online.has(id);
}

// Um batimento por minuto enquanto a aba está visível (o banco só grava se passaram 20 s) e uma consulta em lote
// (até 100 ids por vez) dos perfis que estão na tela. Sem aba visível ou sem rede, nada é enviado.
export function ProvedorPresenca({ ativo, children }: { ativo: boolean; children: ReactNode }) {
  const [online, setOnline] = useState<ReadonlySet<string>>(new Set());
  const contagem = useRef(new Map<string, number>());
  const agenda = useRef<ReturnType<typeof setTimeout> | null>(null);

  const atualizar = useCallback(async () => {
    if (document.visibilityState !== "visible" || !navigator.onLine) return;
    const ids = [...contagem.current.keys()];
    if (ids.length === 0) return;
    const novos = new Set<string>();
    for (let i = 0; i < ids.length; i += 100) {
      for (const id of await consultarPresencas(ids.slice(i, i + 100)).catch(() => [])) novos.add(id);
    }
    setOnline(novos);
  }, []);

  const registrar = useCallback((id: string) => {
    contagem.current.set(id, (contagem.current.get(id) ?? 0) + 1);
    if (agenda.current) clearTimeout(agenda.current);
    agenda.current = setTimeout(() => void atualizar(), 200);
    return () => {
      const n = (contagem.current.get(id) ?? 1) - 1;
      if (n <= 0) contagem.current.delete(id);
      else contagem.current.set(id, n);
    };
  }, [atualizar]);

  useEffect(() => {
    if (!ativo) return;
    const bater = () => {
      if (document.visibilityState === "visible" && navigator.onLine) void batimentoPresenca().catch(() => {});
    };
    const aoVoltar = () => { bater(); void atualizar(); };
    bater();
    const t1 = setInterval(bater, BATIMENTO_MS);
    const t2 = setInterval(() => void atualizar(), ATUALIZAR_MS);
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      clearInterval(t1);
      clearInterval(t2);
      document.removeEventListener("visibilitychange", aoVoltar);
    };
  }, [ativo, atualizar]);

  const valor = useMemo<Ctx>(() => (ativo ? { online, registrar } : null), [ativo, online, registrar]);
  return <PresencaCtx.Provider value={valor}>{children}</PresencaCtx.Provider>;
}
