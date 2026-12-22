import type { Metadata } from "next";
import { filtroDaUrl, PaginaAgenda } from "@/features/agenda/PaginaAgenda";
import { exigirMembro } from "@/lib/sessao";

export const metadata: Metadata = { title: "Agenda" };

// Edição específica. Id que não existe, venceu (30 dias) ou ainda é rascunho cai no mesmo aviso de "não disponível":
// o banco só devolve edição publicada e dentro da guarda.
export default async function EdicaoPage({ params, searchParams }: PageProps<"/agenda/[id]">) {
  const { id } = await params;
  await exigirMembro({ proxima: `/agenda/${encodeURIComponent(id).slice(0, 60)}` });
  const sp = await searchParams;
  return <PaginaAgenda id={id} filtro={filtroDaUrl(sp.tipo)} />;
}
