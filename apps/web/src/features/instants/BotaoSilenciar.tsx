"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui";
import { desilenciarInstants, silenciarInstants } from "./acoes";

type Props = { usuario: string; nome: string; silenciado?: boolean; aoMudar?: () => void };

// Silenciar é só para Instants novos e pendentes. A outra pessoa não é avisada (para ela, você só "ainda não viu").
export function BotaoSilenciar({ usuario, nome, silenciado = false, aoMudar }: Props) {
  const router = useRouter();
  const [ocupado, setOcupado] = useState(false);
  const [feito, setFeito] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function alternar() {
    setOcupado(true);
    setErro(null);
    const r = await (silenciado ? desilenciarInstants(usuario) : silenciarInstants(usuario)).catch(() => ({ ok: false as const, motivo: "indisponivel" as const }));
    setOcupado(false);
    if (r.ok) {
      setFeito(true);
      aoMudar?.();
      router.refresh();
    } else setErro(r.motivo === "limite" ? "Limite de ações atingido. Tente de novo em instantes." : "Não foi possível agora. Tente de novo.");
  }

  if (feito && !silenciado) return <span role="status">Instants de {nome} silenciados.</span>;
  return (
    <>
      <Button variant="ghost" onClick={() => void alternar()} loading={ocupado} aria-label={`${silenciado ? "Voltar a receber" : "Silenciar"} Instants de ${nome}`}>
        {silenciado ? "Voltar a receber" : "Silenciar"}
      </Button>
      {erro ? <span role="alert">{erro}</span> : null}
    </>
  );
}
