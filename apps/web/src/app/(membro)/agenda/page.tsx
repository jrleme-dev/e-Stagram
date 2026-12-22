import type { Metadata } from "next";
import { filtroDaUrl, PaginaAgenda } from "@/features/agenda/PaginaAgenda";
import { exigirMembro } from "@/lib/sessao";

export const metadata: Metadata = { title: "Agenda" };

// Edição mais nova (Diária de hoje, quando existe) com o histórico dos últimos 30 dias ao lado.
export default async function AgendaPage({ searchParams }: PageProps<"/agenda">) {
  await exigirMembro({ proxima: "/agenda" });
  const sp = await searchParams;
  return <PaginaAgenda filtro={filtroDaUrl(sp.tipo)} />;
}
