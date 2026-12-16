import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, ErrorState } from "@/components/ui";
import { FormTicketAdmin } from "@/features/feedback/FormTicketAdmin";
import f from "@/features/feedback/feedback.module.css";
import { ROTULO_STATUS, ROTULO_TIPO, STATUS_TICKET, ehStatusTicket, type TicketAdmin } from "@/features/feedback/tipos";
import { quandoAbsoluto } from "@/features/feed/tempo";
import s from "@/features/governanca/governanca.module.css";
import { exigirMembro } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export const metadata: Metadata = { title: "Tickets" };

export default async function Tickets({ searchParams }: PageProps<"/admin/tickets">) {
  await exigirMembro({ admin: true, proxima: "/admin/tickets" });
  const sp = await searchParams;
  const filtro = typeof sp.status === "string" && ehStatusTicket(sp.status) ? sp.status : undefined;
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("admin_listar_tickets", { p_status: filtro, p_limite: 50 });
  const lista = (data ?? []) as TicketAdmin[];

  return (
    <main id="conteudo" className={s.admin}>
      <h1 className={s.titulo}>Tickets</h1>
      <nav className={f.filtros} aria-label="Filtrar por situação">
        <Link href="/admin/tickets" aria-current={filtro ? undefined : "true"}>Todos</Link>
        {STATUS_TICKET.map((x) => (
          <Link key={x.valor} href={`/admin/tickets?status=${x.valor}`} aria-current={filtro === x.valor ? "true" : undefined}>{x.rotulo}</Link>
        ))}
      </nav>
      {error ? (
        <ErrorState titulo="Não foi possível carregar os tickets" />
      ) : lista.length === 0 ? (
        <EmptyState titulo="Nenhum ticket" />
      ) : (
        <ul className={f.lista}>
          {lista.map((t) => (
            <li key={t.id} className={f.item}>
              <strong>{t.titulo}</strong>
              <span className={f.meta}>
                {ROTULO_TIPO[t.tipo]} · {ROTULO_STATUS[t.status]} · {quandoAbsoluto(t.criado_em)} · @{t.autor_usuario}
                {t.pagina ? <> · {t.pagina}</> : null}
              </span>
              <p className={f.texto}>{t.descricao}</p>
              <FormTicketAdmin id={t.id} status={t.status} nota={t.nota_admin} />
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
