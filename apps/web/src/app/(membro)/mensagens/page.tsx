import type { Metadata } from "next";
import { ErrorState } from "@/components/ui";
import { ListaConversas } from "@/features/mensagens/ListaConversas";
import { buscarConversas } from "@/features/mensagens/dados";
import s from "@/features/mensagens/mensagens.module.css";
import { exigirMembro } from "@/lib/sessao";

export const metadata: Metadata = { title: "Mensagens" };

export default async function MensagensPage() {
  await exigirMembro();
  const conversas = await buscarConversas().catch(() => null);
  return (
    <div className={s.wrap}>
      <h1 className={s.titulo}>Mensagens</h1>
      {conversas ? <ListaConversas iniciais={conversas} /> : <ErrorState titulo="Não foi possível carregar as mensagens" texto="Atualize a página em instantes." />}
    </div>
  );
}
