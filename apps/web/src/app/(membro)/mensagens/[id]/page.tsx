import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ErrorState } from "@/components/ui";
import { ehUuid } from "@/features/interacoes/cursor";
import { Conversa } from "@/features/mensagens/Conversa";
import { buscarEstado, buscarMensagens } from "@/features/mensagens/dados";
import { TAMANHO_PAGINA } from "@/features/mensagens/tipos";
import { exigirMembro } from "@/lib/sessao";

export const metadata: Metadata = { title: "Conversa" };

export default async function ConversaPage({ params }: PageProps<"/mensagens/[id]">) {
  await exigirMembro();
  const { id } = await params;
  if (!ehUuid(id)) notFound();
  const estado = await buscarEstado(id);
  if (!estado) notFound();
  const mensagens = await buscarMensagens(id, { limite: TAMANHO_PAGINA }).catch(() => null);
  if (!mensagens) return <ErrorState titulo="Não foi possível carregar a conversa" texto="Atualize a página em instantes." />;
  return (
    <>
      <h1 className="sr-only">Conversa com {estado.nome ?? "conta indisponível"}</h1>
      <Conversa key={id} conversaId={id} estado={estado} iniciais={mensagens} temMaisInicial={mensagens.length === TAMANHO_PAGINA} />
    </>
  );
}
