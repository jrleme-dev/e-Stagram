"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import { useOnline } from "@/lib/conectividade";
import { iniciarConversa } from "./acoes";

// Aparece só quando a conversa é possível (seguimento mútuo); o banco confere de novo ao abrir.
export function BotaoMensagem({ id, nome }: { id: string; nome: string }) {
  const roteador = useRouter();
  const online = useOnline();
  const [erro, setErro] = useState(false);
  const [pendente, iniciar] = useTransition();

  function abrir() {
    setErro(false);
    iniciar(async () => {
      const r = await iniciarConversa(id).catch(() => null);
      if (r?.ok) roteador.push(`/mensagens/${r.id}`);
      else setErro(true);
    });
  }

  return (
    <>
      <Button variant="secondary" loading={pendente} disabled={!online} onClick={abrir} aria-label={`Enviar mensagem para ${nome}`}>Mensagem</Button>
      {erro ? <p role="alert" className="sr-only">Não foi possível abrir a conversa agora.</p> : null}
    </>
  );
}
