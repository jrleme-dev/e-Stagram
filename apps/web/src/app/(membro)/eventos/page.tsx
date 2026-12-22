import type { Metadata } from "next";
import { abaDaUrl, ListaEventos } from "@/features/eventos/ListaEventos";
import { exigirMembro } from "@/lib/sessao";

export const metadata: Metadata = { title: "Eventos" };

export default async function EventosPage({ searchParams }: PageProps<"/eventos">) {
  await exigirMembro({ proxima: "/eventos" });
  const sp = await searchParams;
  return <ListaEventos aba={abaDaUrl(sp.aba)} />;
}
