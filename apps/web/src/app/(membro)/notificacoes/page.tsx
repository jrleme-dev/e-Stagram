import type { Metadata } from "next";
import { ErrorState } from "@/components/ui";
import { ListaNotificacoes } from "@/features/notificacoes/ListaNotificacoes";
import { buscarNotificacoes } from "@/features/notificacoes/dados";
import s from "@/features/notificacoes/notificacoes.module.css";
import { exigirMembro } from "@/lib/sessao";

export const metadata: Metadata = { title: "Notificações" };

export default async function NotificacoesPage() {
  await exigirMembro();
  const pagina = await buscarNotificacoes().catch(() => null);
  return (
    <>
      <h1 className={s.titulo}>Notificações</h1>
      {pagina ? <ListaNotificacoes iniciais={pagina.itens} proximo={pagina.proximo} /> : <ErrorState titulo="Não foi possível carregar as notificações" texto="Atualize a página em instantes." />}
    </>
  );
}
