"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { definirReacao } from "@/features/interacoes/acoes";
import { SEM_REACOES, trocarReacao, type ResumoReacoes } from "@/features/interacoes/reacoes-tipos";

type Valor = {
  /** Para listar quem reagiu; sem `alvoId` (prévia com dados fictícios) a lista não existe. */
  tipo: "post" | "comentario";
  alvoId?: string;
  resumo: ResumoReacoes;
  total: number;
  /** Tenho alguma reação (a curtida clássica = coração). */
  curtido: boolean;
  pendente: boolean;
  aviso: string;
  /** Escolhe uma reação; escolher a mesma de novo tira. */
  reagir: (codigo: string) => Promise<void>;
  /** Botão principal: tira a minha reação, ou reage com coração. */
  alternar: () => Promise<void>;
  /** Duplo toque na imagem: só reage com coração se eu ainda não reagi (nunca tira). */
  curtirSe: () => Promise<boolean>;
};

const Ctx = createContext<Valor | null>(null);
export const useCurtida = () => useContext(Ctx);

type Props = {
  tipo?: "post" | "comentario";
  /** Sem `alvoId` (prévia com dados fictícios): só estado local. */
  alvoId?: string;
  curtido: boolean;
  total: number;
  reacoes?: ResumoReacoes;
  children: ReactNode;
};

// Estado único das reações de um post ou comentário, compartilhado entre o botão, o seletor e o duplo toque.
// Otimista: reconcilia com o total do banco (posts) e reverte em falha. Quem decide permissão, limite e contagem é o banco.
export function CurtidaProvider({ tipo = "post", alvoId, curtido: curtidoInicial, total: totalInicial, reacoes, children }: Props) {
  // Posts antigos sem detalhamento: as curtidas existentes são corações.
  const inicial: ResumoReacoes = reacoes ?? (curtidoInicial || totalInicial > 0
    ? { contagens: totalInicial > 0 ? [{ codigo: "coracao", qtd: totalInicial }] : [], minha: curtidoInicial ? "coracao" : null }
    : SEM_REACOES);
  const [resumo, setResumo] = useState<ResumoReacoes>(inicial);
  const [total, setTotal] = useState(totalInicial);
  const [aviso, setAviso] = useState("");
  const [pendente, setPendente] = useState(false);
  const ocupado = useRef(false);

  const aplicar = useCallback(async (novo: string | null) => {
    const antes = { resumo, total };
    const delta = (novo ? 1 : 0) - (resumo.minha ? 1 : 0);
    if (!alvoId) {
      setResumo(trocarReacao(resumo, novo));
      setTotal((v) => Math.max(0, v + delta));
      return;
    }
    if (ocupado.current) return;
    ocupado.current = true;
    setPendente(true);
    setAviso("");
    setResumo(trocarReacao(resumo, novo));
    setTotal((v) => Math.max(0, v + delta));
    const r = await definirReacao(tipo, alvoId, novo).catch(() => ({ ok: false as const, motivo: "indisponivel" as const }));
    if (r.ok) {
      if (typeof r.total === "number") setTotal(r.total);
    } else {
      setResumo(antes.resumo);
      setTotal(antes.total);
      setAviso(r.motivo === "limite" ? "Muitas ações seguidas. Aguarde um minuto." : "Não foi possível reagir agora. Tente de novo.");
    }
    ocupado.current = false;
    setPendente(false);
  }, [alvoId, tipo, resumo, total]);

  const valor = useMemo<Valor>(() => ({
    tipo, alvoId, resumo, total, pendente, aviso,
    curtido: resumo.minha !== null,
    reagir: (codigo) => aplicar(resumo.minha === codigo ? null : codigo),
    alternar: () => aplicar(resumo.minha ? null : "coracao"),
    curtirSe: async () => {
      if (resumo.minha) return false;
      await aplicar("coracao");
      return true;
    },
  }), [tipo, alvoId, resumo, total, pendente, aviso, aplicar]);

  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}
