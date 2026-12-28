import type { Metadata } from "next";
import { Suspense } from "react";
import { EsqueletoLista } from "@/features/eventos/EsqueletoLista";
import { abaDaUrl, ListaEventos } from "@/features/eventos/ListaEventos";
import { exigirMembro } from "@/lib/sessao";

export const metadata: Metadata = { title: "Eventos" };

export default async function EventosPage({ searchParams }: PageProps<"/eventos">) {
  await exigirMembro({ proxima: "/eventos" });
  const sp = await searchParams;
  const aba = abaDaUrl(sp.aba);
  return (
    <Suspense key={aba} fallback={<EsqueletoLista />}>
      <ListaEventos aba={aba} />
    </Suspense>
  );
}
