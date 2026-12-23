import type { Metadata } from "next";
import { FormPublicar } from "@/features/publicar/FormPublicar";
import { exigirMembro } from "@/lib/sessao";

export const metadata: Metadata = { title: "Publicar" };
// O envio (ação de servidor) regrava GIFs quadro a quadro; dá folga ao servidor (o plano da Vercel limita o máximo).
export const maxDuration = 30;

export default async function PublicarPage() {
  const eu = await exigirMembro({ proxima: "/publicar" });
  return (
    <>
      <h1 className="sr-only">Novo post</h1>
      <FormPublicar nome={eu.nome} />
    </>
  );
}
