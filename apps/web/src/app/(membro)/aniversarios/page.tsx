import type { Metadata } from "next";
import { ListaAniversariantes, hojeBrasilia } from "@/features/aniversarios/ListaAniversariantes";
import { lerMesAno } from "@/features/aniversarios/tipos";
import { exigirMembro } from "@/lib/sessao";

export const metadata: Metadata = { title: "Aniversariantes do mês" };

export default async function AniversariosPage({ searchParams }: PageProps<"/aniversarios">) {
  const eu = await exigirMembro({ proxima: "/aniversarios" });
  const sp = await searchParams;
  const bruto = Array.isArray(sp.mes) ? sp.mes[0] : sp.mes;
  // O mês na URL é só navegação (nada pessoal); fora do formato ou do intervalo volta para o mês atual.
  const hoje = hojeBrasilia();
  const { ano, mes } = lerMesAno(bruto) ?? hoje;
  return <ListaAniversariantes ano={ano} mes={mes} perfilId={eu.id} />;
}
