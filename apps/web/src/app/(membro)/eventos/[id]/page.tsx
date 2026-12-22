import type { Metadata } from "next";
import { DetalheEvento, EventoIndisponivel } from "@/features/eventos/DetalheEvento";
import { obterEvento } from "@/features/eventos/dados";
import { ErrorState } from "@/components/ui";
import { buscarPagina } from "@/features/feed/dados";
import { Comentarios } from "@/features/interacoes/Comentarios";
import { buscarComentarios } from "@/features/interacoes/dados";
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
  // Reações e comentários são os do post do evento no feed (ficam juntos aqui e lá).
  const post = evento.postId ? (await buscarPagina({ aba: "detalhe", postId: evento.postId }).catch(() => null))?.posts[0] : undefined;
  const coms = post ? await buscarComentarios(post.id).catch(() => ({ comentarios: [], proximo: null })) : null;
  return (
    <DetalheEvento
      evento={evento}
      eu={{ id: eu.id, admin: eu.papel === "admin" }}
      interacoes={post ? { curtido: post.curtido ?? false, curtidas: post.curtidas ?? 0, comentarios: post.comentarios ?? 0, reacoes: post.reacoes } : undefined}
      comentarios={post && coms ? <Comentarios key={post.id} postId={post.id} iniciais={coms.comentarios} proximo={coms.proximo} eu={{ nome: eu.nome, usuario: eu.usuario }} /> : undefined}
    />
  );
}
