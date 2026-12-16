"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { alternarCurtida } from "@/features/interacoes/acoes";

type Valor = {
  curtido: boolean;
  total: number;
  pendente: boolean;
  aviso: string;
  /** Curtir/descurtir (botão). */
  alternar: () => Promise<void>;
  /** Só curtir (duplo toque na imagem): se já curtiu, não descurte. */
  curtirSe: () => Promise<boolean>;
};

const Ctx = createContext<Valor | null>(null);
export const useCurtida = () => useContext(Ctx);

// Estado único da curtida de um post, compartilhado entre o botão e o duplo toque na imagem.
// Com `postId`: otimista, reconcilia com o total do banco e reverte em falha. Sem `postId` (prévia): só local.
export function CurtidaProvider({ postId, inicial, total: totalInicial, children }: { postId?: string; inicial: boolean; total: number; children: ReactNode }) {
  const [curtido, setCurtido] = useState(inicial);
  const [total, setTotal] = useState(totalInicial);
  const [aviso, setAviso] = useState("");
  const [pendente, setPendente] = useState(false);
  const ocupado = useRef(false);

  const aplicar = useCallback(async (novo: boolean) => {
    if (!postId) {
      setCurtido(novo);
      setTotal((v) => Math.max(0, v + (novo ? 1 : -1)));
      return;
    }
    if (ocupado.current) return;
    ocupado.current = true;
    setPendente(true);
    const antes = { curtido, total };
    setAviso("");
    setCurtido(novo);
    setTotal((v) => Math.max(0, v + (novo ? 1 : -1)));
    const r = await alternarCurtida(postId, novo).catch(() => ({ ok: false as const, motivo: "indisponivel" as const }));
    if (r.ok) setTotal(r.total);
    else {
      setCurtido(antes.curtido);
      setTotal(antes.total);
      setAviso(r.motivo === "limite" ? "Muitas ações seguidas. Aguarde um minuto." : "Não foi possível curtir agora. Tente de novo.");
    }
    ocupado.current = false;
    setPendente(false);
  }, [postId, curtido, total]);

  const valor = useMemo<Valor>(() => ({
    curtido, total, pendente, aviso,
    alternar: () => aplicar(!curtido),
    curtirSe: async () => {
      if (curtido) return false;
      await aplicar(true);
      return true;
    },
  }), [curtido, total, pendente, aviso, aplicar]);

  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}
