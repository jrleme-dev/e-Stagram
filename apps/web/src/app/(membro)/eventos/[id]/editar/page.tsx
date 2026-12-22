import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ErrorState } from "@/components/ui";
import { obterEvento, urlsDeCapas } from "@/features/eventos/dados";
import { EventoIndisponivel } from "@/features/eventos/DetalheEvento";
import { FormEvento } from "@/features/eventos/FormEvento";
import s from "@/features/eventos/eventos.module.css";
import { exigirMembro } from "@/lib/sessao";

export const metadata: Metadata = { title: "Editar evento" };

export default async function EditarEventoPage({ params }: PageProps<"/eventos/[id]/editar">) {
  const { id } = await params;
  await exigirMembro({ proxima: `/eventos/${id}/editar` });
  let evento;
  try {
    evento = await obterEvento(id);
  } catch {
    return <ErrorState titulo="Não foi possível carregar o evento" texto="Atualize a página em instantes." />;
  }
  if (!evento) return <EventoIndisponivel />;
  if (!evento.podeGerir || evento.estado === "cancelado") redirect(`/eventos/${id}`);
  const capas = await urlsDeCapas([evento.capa?.path]);
  return (
    <div className={s.pagina}>
      <h1 className={s.cabTitulo}>Editar evento</h1>
      <FormEvento evento={evento} capaAtualUrl={evento.capa ? capas.get(evento.capa.path) : undefined} />
    </div>
  );
}
