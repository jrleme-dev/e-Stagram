"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui";
import { useOnline } from "@/lib/conectividade";
import { alternarSeguir } from "./acoes";

// Seguir é unilateral, sem aprovação. Atualiza só depois da resposta do servidor; em falha, mantém o estado e avisa.
export function BotaoSeguir({ id, nome, inicial }: { id: string; nome: string; inicial: boolean }) {
  const [seguindo, setSeguindo] = useState(inicial);
  const [falhou, setFalhou] = useState(false);
  const [pendente, iniciar] = useTransition();
  const online = useOnline();

  function alternar() {
    setFalhou(false);
    iniciar(async () => {
      const r = await alternarSeguir(id, !seguindo);
      if (r.ok) setSeguindo(r.seguindo);
      else setFalhou(true);
    });
  }

  return (
    <>
      <Button
        variant={seguindo ? "secondary" : "primary"}
        aria-pressed={seguindo}
        aria-label={`${seguindo ? "Deixar de seguir" : "Seguir"} ${nome}`}
        loading={pendente}
        disabled={!online}
        onClick={alternar}
      >
        {seguindo ? "Seguindo" : "Seguir"}
      </Button>
      {falhou ? <p role="alert" className="sr-only">Não foi possível atualizar. Tente de novo.</p> : null}
    </>
  );
}
