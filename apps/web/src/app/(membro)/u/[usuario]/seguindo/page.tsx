import type { Metadata } from "next";
import { PaginaLista } from "@/features/pessoas/PaginaLista";

export const metadata: Metadata = { title: "Seguindo" };

export default async function SeguindoPage({ params }: PageProps<"/u/[usuario]/seguindo">) {
  const { usuario } = await params;
  return <PaginaLista usuario={usuario} tipo="seguindo" />;
}
