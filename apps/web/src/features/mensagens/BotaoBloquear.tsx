"use client";

import { useState } from "react";
import { Button, Dialog } from "@/components/ui";
import { bloquearPerfil } from "./acoes";
import { FRASE_ERRO } from "./tipos";

export function BotaoBloquear({ id, nome }: { id: string; nome: string }) {
  const [aberto, setAberto] = useState(false);
  const [agindo, setAgindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function bloquear() {
    setAgindo(true);
    setErro(null);
    const r = await bloquearPerfil(id).catch(() => null);
    if (r?.ok) window.location.reload();
    else {
      setErro(r && !r.ok ? FRASE_ERRO[r.motivo] : FRASE_ERRO.rede);
      setAgindo(false);
    }
  }

  return (
    <>
      <Button variant="ghost" onClick={() => setAberto(true)} aria-label={`Bloquear ${nome}`}>Bloquear</Button>
      <Dialog
        aberto={aberto}
        onFechar={() => setAberto(false)}
        titulo={`Bloquear ${nome}?`}
        acoes={
          <>
            <Button variant="secondary" onClick={() => setAberto(false)} disabled={agindo}>Cancelar</Button>
            <Button variant="danger" onClick={() => void bloquear()} loading={agindo}>Bloquear</Button>
          </>
        }
      >
        <p>Vocês deixam de se seguir, não trocam mais mensagens nem se marcam, e os Instants entre vocês somem. Os posts continuam visíveis. A pessoa não é avisada. Você pode desbloquear em Preferências.</p>
        {erro ? <p role="alert">{erro}</p> : null}
      </Dialog>
    </>
  );
}
