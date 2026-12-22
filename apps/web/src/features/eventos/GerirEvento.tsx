"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Dialog, IconPencil, IconTrash, Textarea, useToast } from "@/components/ui";
import { cx } from "@/components/ui/cx";
import { cancelarEvento, removerEvento } from "./acoes";
import s from "./eventos.module.css";

type Props = { id: string; titulo: string; cancelado: boolean; souCriador: boolean; souAdmin: boolean };

/** Painel "Gerenciar evento": editar e cancelar (criador ou admin), remover (só admin). O banco confere tudo de novo. */
export function GerirEvento({ id, titulo, cancelado, souCriador, souAdmin }: Props) {
  const router = useRouter();
  const { avisar } = useToast();
  const [dialogo, setDialogo] = useState<"cancelar" | "remover" | null>(null);
  const [motivo, setMotivo] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const motivoObrigatorio = dialogo === "remover" || (dialogo === "cancelar" && !souCriador);
  const motivoOk = !motivoObrigatorio || motivo.trim().length >= 3;

  function fechar() {
    if (ocupado) return;
    setDialogo(null);
    setMotivo("");
    setErro(null);
  }

  async function confirmar() {
    if (!dialogo) return;
    setOcupado(true);
    setErro(null);
    const r = await (dialogo === "cancelar" ? cancelarEvento(id, motivo) : removerEvento(id, motivo)).catch(() => null);
    setOcupado(false);
    if (!r) return setErro("Não foi possível agora. Tente de novo em instantes.");
    if (!r.ok) return setErro(r.mensagem);
    const foiRemover = dialogo === "remover";
    setDialogo(null);
    setMotivo("");
    avisar(foiRemover ? "Evento removido." : "Evento cancelado.");
    if (foiRemover) router.replace("/eventos");
    else router.refresh();
  }

  return (
    <section className={s.painel} aria-labelledby="gerir-titulo">
      <h2 id="gerir-titulo">Gerenciar evento</h2>
      <div className={s.campos}>
        {!cancelado ? (
          <Link href={`/eventos/${id}/editar`} className={s.botao}><IconPencil size={20} /> Editar evento</Link>
        ) : null}
        {!cancelado ? (
          <button type="button" className={cx(s.botao, s.perigo)} onClick={() => setDialogo("cancelar")}>Cancelar evento</button>
        ) : null}
        {souAdmin ? (
          <button type="button" className={cx(s.botao, s.perigo)} onClick={() => setDialogo("remover")}><IconTrash size={20} /> Remover evento</button>
        ) : null}
      </div>
      <Dialog
        aberto={dialogo !== null}
        onFechar={fechar}
        titulo={dialogo === "remover" ? "Remover este evento?" : "Cancelar este evento?"}
        acoes={
          <>
            <Button variant="ghost" onClick={fechar} disabled={ocupado}>Voltar</Button>
            <Button variant="danger" onClick={() => void confirmar()} loading={ocupado} disabled={!motivoOk}>
              {dialogo === "remover" ? "Remover evento" : "Cancelar evento"}
            </Button>
          </>
        }
      >
        <p className={s.texto} style={{ marginBottom: 12 }}>
          {dialogo === "remover"
            ? `«${titulo}» some para todos, junto com o post no feed e os lembretes. O criador é avisado. Não dá para desfazer.`
            : `«${titulo}» continua visível por 7 dias como cancelado. Quem marcou lembrete é avisado.`}
        </p>
        <Textarea
          label={motivoObrigatorio ? "Motivo (obrigatório)" : "Motivo (opcional)"}
          value={motivo} maxLength={300} rows={3} onChange={(e) => setMotivo(e.target.value)}
        />
        {erro ? <p className={s.erro} role="alert">{erro}</p> : null}
      </Dialog>
    </section>
  );
}
