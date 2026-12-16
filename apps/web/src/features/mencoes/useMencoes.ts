"use client";

import { useEffect, useRef, useState } from "react";
import { sugerirMencoes, type Sugestao } from "./acoes";
import { mencaoEmDigitacao } from "./texto";

/**
 * Autocompletar de "@" para um textarea controlado. Pede sugestões ao servidor 150 ms depois da última tecla
 * (quem eu sigo vem primeiro); só o banco decide quem pode ser marcado.
 */
export function useMencoes(
  campo: React.RefObject<HTMLTextAreaElement | null>,
  texto: string,
  mudar: (novo: string) => void,
) {
  const [sugestoes, setSugestoes] = useState<Sugestao[]>([]);
  const [ativa, setAtiva] = useState(0);
  const [alvo, setAlvo] = useState<{ inicio: number; fim: number } | null>(null);
  const pedido = useRef(0);
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (espera.current) clearTimeout(espera.current); }, []);

  function fechar() {
    pedido.current++;
    if (espera.current) clearTimeout(espera.current);
    setSugestoes([]);
    setAlvo(null);
  }

  function aoDigitar(valor: string, cursor: number) {
    mudar(valor);
    const em = mencaoEmDigitacao(valor, cursor);
    const meu = ++pedido.current;
    if (espera.current) clearTimeout(espera.current);
    if (!em) { setSugestoes([]); setAlvo(null); return; }
    setAlvo({ inicio: em.inicio, fim: cursor });
    espera.current = setTimeout(() => {
      void sugerirMencoes(em.consulta).then((r) => {
        if (meu !== pedido.current) return;
        setSugestoes(r.ok ? r.itens : []);
        setAtiva(0);
      });
    }, 150);
  }

  function escolher(s: Sugestao) {
    if (!alvo) return;
    const depois = texto.slice(alvo.fim);
    const novo = `${texto.slice(0, alvo.inicio)}@${s.usuario}${depois.startsWith(" ") ? "" : " "}${depois}`;
    const pos = alvo.inicio + s.usuario.length + 2;
    mudar(novo);
    fechar();
    requestAnimationFrame(() => { campo.current?.focus(); campo.current?.setSelectionRange(pos, pos); });
  }

  /** Devolve true se a tecla foi usada pela lista (setas, Enter/Tab escolhem, Esc fecha). */
  function aoTeclar(e: React.KeyboardEvent<HTMLTextAreaElement>): boolean {
    if (sugestoes.length === 0) return false;
    if (e.key === "ArrowDown") { e.preventDefault(); setAtiva((a) => (a + 1) % sugestoes.length); return true; }
    if (e.key === "ArrowUp") { e.preventDefault(); setAtiva((a) => (a - 1 + sugestoes.length) % sugestoes.length); return true; }
    if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); escolher(sugestoes[ativa]); return true; }
    if (e.key === "Escape") { e.preventDefault(); fechar(); return true; }
    return false;
  }

  return { sugestoes, ativa, aoDigitar, aoTeclar, escolher, fechar };
}
