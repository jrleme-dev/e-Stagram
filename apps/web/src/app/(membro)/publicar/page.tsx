import type { Metadata } from "next";
import { FormPublicar } from "@/features/publicar/FormPublicar";
import { exigirMembro } from "@/lib/sessao";

export const metadata: Metadata = { title: "Publicar" };

export default async function PublicarPage() {
  const eu = await exigirMembro({ proxima: "/publicar" });
  return (
    <>
      <h1 className="sr-only">Novo post</h1>
      <FormPublicar nome={eu.nome} />
    </>
  );
}
