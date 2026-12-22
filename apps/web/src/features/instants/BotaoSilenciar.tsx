"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Dialog } from "@/components/ui";
import { IconMute } from "@/components/ui/icons";
import { desilenciarInstants, silenciarInstants } from "./acoes";

type Props = { usuario: string; nome: string; silenciado?: boolean; aoMudar?: () => void; variante?: "texto" | "icone" };

// Silenciar é só para Instants novos e pendentes. A outra pessoa não é avisada (para ela, você só "ainda não viu").
// Silenciar pede confirmação; voltar a receber é direto (não esconde nada).
export function BotaoSilenciar({ usuario, nome, silenciado = false, aoMudar, variante = "texto" }: Props) {
  const router = useRouter();
  const [ocupado, setOcupado] = useState(false);
  const [feito, setFeito] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function alternar() {
    setOcupado(true);
    setErro(null);
    const r = await (silenciado ? desilenciarInstants(usuario) : silenciarInstants(usuario)).catch(() => ({ ok: false as const, motivo: "indisponivel" as const }));
    setOcupado(false);
    if (r.ok) {
      setConfirmando(false);
      setFeito(true);
      aoMudar?.();
      router.refresh();
    } else setErro(r.motivo === "limite" ? "Limite de ações atingido. Tente de novo em instantes." : "Não foi possível agora. Tente de novo.");
  }

  if (feito && !silenciado) return <span role="status">Instants de {nome} silenciados.</span>;
  const rotulo = `${silenciado ? "Voltar a receber" : "Silenciar"} Instants de ${nome}`;
  return (
    <>
      {silenciado ? (
        <Button variant="secondary" onClick={() => void alternar()} loading={ocupado} aria-label={rotulo}>Voltar a receber</Button>
      ) : variante === "icone" ? (
        <Button variant="secondary" onClick={() => setConfirmando(true)} aria-label={rotulo} title="Silenciar Instants" style={{ width: 46, minWidth: 46, padding: 0 }}>
          <IconMute size={20} />
        </Button>
      ) : (
        <Button variant="ghost" onClick={() => setConfirmando(true)} aria-label={rotulo}>Silenciar</Button>
      )}
      {erro && !confirmando ? <span role="alert">{erro}</span> : null}
      <Dialog
        aberto={confirmando}
        onFechar={() => setConfirmando(false)}
        titulo={`Silenciar Instants de ${nome}?`}
        acoes={
          <>
            <Button variant="secondary" onClick={() => setConfirmando(false)} disabled={ocupado}>Cancelar</Button>
            <Button onClick={() => void alternar()} loading={ocupado}>Silenciar</Button>
          </>
        }
      >
        <p>Você deixa de receber e de ser notificado dos Instants novos de @{usuario}. Os que estão pendentes ficam escondidos. {nome} não é avisado(a); você pode voltar a receber em “Gerenciar silenciados”.</p>
        {erro ? <p role="alert">{erro}</p> : null}
      </Dialog>
    </>
  );
}
