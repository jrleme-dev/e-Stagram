"use client";

import { useActionState } from "react";
import { Button, Textarea } from "@/components/ui";
import { atualizarTicket } from "./acoes";
import { NOTA_MAX, STATUS_TICKET, type EstadoTicket, type StatusTicket } from "./tipos";
import s from "./feedback.module.css";

export function FormTicketAdmin({ id, status, nota }: { id: string; status: StatusTicket; nota: string | null }) {
  const [estado, enviar, pendente] = useActionState<EstadoTicket, FormData>(atualizarTicket, {});
  return (
    <form action={enviar} className={s.form}>
      <input type="hidden" name="id" value={id} />
      <label className={s.meta} htmlFor={`st-${id}`}>Situação</label>
      <select id={`st-${id}`} name="status" className={s.sel} defaultValue={status}>
        {STATUS_TICKET.map((x) => <option key={x.valor} value={x.valor}>{x.rotulo}</option>)}
      </select>
      <Textarea label="Resposta para a pessoa (opcional)" name="nota" rows={2} maxLength={NOTA_MAX} defaultValue={nota ?? ""} />
      {estado.erro ? <p className={s.erro} role="alert">{estado.erro}</p> : null}
      {estado.ok ? <p className={s.ok} role="status">{estado.ok}</p> : null}
      <div><Button type="submit" variant="secondary" loading={pendente}>Salvar</Button></div>
    </form>
  );
}
