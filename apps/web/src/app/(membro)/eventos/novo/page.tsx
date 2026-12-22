import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, IconCalendarStar } from "@/components/ui";
import { souOrganizador } from "@/features/eventos/dados";
import { FormEvento } from "@/features/eventos/FormEvento";
import s from "@/features/eventos/eventos.module.css";
import { exigirMembro } from "@/lib/sessao";

export const metadata: Metadata = { title: "Novo evento" };

export default async function NovoEventoPage() {
  await exigirMembro({ proxima: "/eventos/novo" });
  if (!(await souOrganizador())) {
    return (
      <EmptyState
        icone={<IconCalendarStar />} titulo="Você não é organizador de eventos"
        texto="Peça a um administrador a permissão de organizador para criar eventos."
        acao={<Link href="/eventos" className={s.botao}>Voltar aos eventos</Link>}
      />
    );
  }
  return (
    <div className={s.pagina}>
      <h1 className={s.cabTitulo}>Novo evento</h1>
      <FormEvento />
    </div>
  );
}
