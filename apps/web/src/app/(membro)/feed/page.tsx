import type { Metadata } from "next";
import { cookies } from "next/headers";
import { buscarPagina } from "@/features/feed/dados";
import { FeedLista } from "@/features/feed/FeedLista";
import { abaValida, COOKIE_ABA, type AbaFeed } from "@/features/feed/tipos";
import { ErrorState } from "@/components/ui";
import { FaixaFestiva } from "@/features/festivos/FaixaFestiva";
import { CartaoAgenda } from "@/features/agenda/CartaoAgenda";
import { FaixaEventos } from "@/features/eventos/FaixaEventos";
import { CartaoInstants } from "@/features/instants/CartaoInstants";
import { ChamadaPublicar } from "@/features/feed/ChamadaPublicar";
import { exigirMembro } from "@/lib/sessao";
import sf from "@/features/feed/feed.module.css";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export const metadata: Metadata = { title: "Início" };

// Aba: ?tab= manda; senão a última usada neste aparelho (cookie); senão "geral" (primeiro acesso).
export default async function FeedPage({ searchParams }: PageProps<"/feed">) {
  const eu = await exigirMembro({ proxima: "/feed" });
  const sp = await searchParams;
  const daUrl = Array.isArray(sp.tab) ? sp.tab[0] : sp.tab;
  const lembrada = (await cookies()).get(COOKIE_ABA)?.value;
  const aba: AbaFeed = abaValida(daUrl) ? daUrl : abaValida(lembrada) ? lembrada : "geral";

  // Instante lido ANTES da consulta: um post publicado durante a leitura vira "novo", nunca se perde.
  const desde = new Date().toISOString();
  const pagina = await buscarPagina({ aba }).catch(() => null);
  // Quem é a conta (do JWT já validado pelo proxy e pelo layout): isola o feed salvo no aparelho por conta.
  const { data: claims } = await (await criarClienteServidor()).auth.getClaims();
  const uid = claims?.claims?.sub;
  if (!pagina) return <ErrorState titulo="Não foi possível carregar o feed" texto="Atualize a página em instantes." />;
  if (!uid) return <ErrorState titulo="Não foi possível carregar o feed" texto="Atualize a página em instantes." />;
  return (
    <>
      <FaixaFestiva />
      <FaixaEventos />
      <CartaoAgenda />
      <ChamadaPublicar nome={eu.nome} usuario={eu.usuario} />
      {/* No desktop (≥1200) o cartão vive no aside; aqui só no mobile e no tablet. */}
      <CartaoInstants className={sf.soAteDesktop} />
      <FeedLista key={`${aba}-${desde}`} aba={aba} iniciais={pagina.posts} proximo={pagina.proximo} desde={desde} uid={uid} />
    </>
  );
}
