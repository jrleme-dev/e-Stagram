"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Dialog, Textarea } from "@/components/ui";
import { removerComoAdmin } from "./acoes";
import { MOTIVO_ADMIN_MAX, type EstadoAdmin } from "./tipos";
import s from "./governanca.module.css";

// Remoção direta pela administração (sem passar pela fila). Exige motivo; a pessoa é avisada e a ação é auditada.
export function BotaoRemoverAdmin({ tipo, id }: { tipo: "post" | "comentario"; id: string }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, setPendente] = useState(false);

  async function remover() {
    setPendente(true);
    setErro(null);
    const r: EstadoAdmin = await removerComoAdmin(tipo, id, motivo).catch(() => ({ erro: "Não foi possível concluir agora. Tente de novo." }));
    setPendente(false);
    if (r.ok) {
      setAberto(false);
      router.push("/feed");
      router.refresh();
    } else setErro(r.erro ?? "Não foi possível concluir agora.");
  }

  return (
    <>
      <Button variant="danger" onClick={() => { setMotivo(""); setErro(null); setAberto(true); }}>Remover como administrador</Button>
      <Dialog
        aberto={aberto}
        onFechar={() => setAberto(false)}
        titulo={tipo === "post" ? "Remover este post?" : "Remover este comentário?"}
        acoes={
          <>
            <Button variant="secondary" onClick={() => setAberto(false)} disabled={pendente}>Cancelar</Button>
            <Button variant="danger" onClick={() => void remover()} loading={pendente}>Remover</Button>
          </>
        }
      >
        <p>O conteúdo some para todos e a pessoa recebe um aviso com o motivo.</p>
        <Textarea label="Motivo (a pessoa vê e vai para a auditoria)" rows={2} maxLength={MOTIVO_ADMIN_MAX} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
        {erro ? <p className={s.erro} role="alert">{erro}</p> : null}
      </Dialog>
    </>
  );
}
