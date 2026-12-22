import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { VerInstant } from "@/features/instants/VerInstant";
import { listarRecebidos } from "@/features/instants/dados";
import { ehUuid } from "@/features/interacoes/cursor";
import { exigirMembro } from "@/lib/sessao";

export const metadata: Metadata = { title: "Instant", robots: { index: false } };

// Esta página só mostra quem enviou (da caixa, que não consome nada). O conteúdo só sai de abrirInstant, ao apertar "Abrir".
export default async function VerInstantPage({ params }: PageProps<"/instants/ver/[id]">) {
  const { id } = await params;
  if (!ehUuid(id)) notFound();
  await exigirMembro({ proxima: `/instants/ver/${id}` });
  const recebidos = await listarRecebidos().catch(() => []);
  const item = recebidos.find((i) => i.id === id);
  if (!item) notFound();
  return <VerInstant id={id} autorNome={item.autorNome} autorUsuario={item.autorUsuario} expiraQuando={item.expiraQuando} />;
}
