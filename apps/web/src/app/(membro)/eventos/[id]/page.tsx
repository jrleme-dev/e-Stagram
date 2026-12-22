import type { Metadata } from "next";
import { DetalheEvento, EventoIndisponivel } from "@/features/eventos/DetalheEvento";
import { obterEvento } from "@/features/eventos/dados";
import { ErrorState } from "@/components/ui";
import { exigirMembro } from "@/lib/sessao";

export const metadata: Metadata = { title: "Evento" };

export default async function EventoPage({ params }: PageProps<"/eventos/[id]">) {
  const { id } = await params;
  const eu = await exigirMembro({ proxima: `/eventos/${id}` });
  let evento;
  try {
    evento = await obterEvento(id);
  } catch {
    return <ErrorState titulo="Não foi possível carregar o evento" texto="Atualize a página em instantes." />;
  }
  if (!evento) return <EventoIndisponivel />;
  return <DetalheEvento evento={evento} eu={{ id: eu.id, admin: eu.papel === "admin" }} />;
}
