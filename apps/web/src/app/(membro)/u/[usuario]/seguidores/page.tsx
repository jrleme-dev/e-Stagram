import type { Metadata } from "next";
import { PaginaLista } from "@/features/pessoas/PaginaLista";

export const metadata: Metadata = { title: "Seguidores" };

export default async function SeguidoresPage({ params }: PageProps<"/u/[usuario]/seguidores">) {
  const { usuario } = await params;
  return <PaginaLista usuario={usuario} tipo="seguidores" />;
}
