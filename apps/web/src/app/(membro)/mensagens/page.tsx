import type { Metadata } from "next";
import { EmptyState } from "@/components/ui";
import s from "@/features/mensagens/mensagens.module.css";

export const metadata: Metadata = { title: "Conversas" };

// A lista fica no layout. Aqui só o espaço vazio do painel direito (no mobile esta tela some e a lista ocupa tudo).
export default function MensagensPage() {
  return (
    <div className={s.selecione}>
      <EmptyState titulo="Selecione uma conversa" texto="Escolha alguém na lista para ver as mensagens." />
    </div>
  );
}
