import type { ReactNode } from "react";
import { ErrorState } from "@/components/ui";
import { ListaConversas } from "@/features/mensagens/ListaConversas";
import { PainelDuplo } from "@/features/mensagens/PainelDuplo";
import { buscarConversas } from "@/features/mensagens/dados";
import s from "@/features/mensagens/mensagens.module.css";
import { exigirMembro } from "@/lib/sessao";

export default async function MensagensLayout({ children }: { children: ReactNode }) {
  await exigirMembro();
  const conversas = await buscarConversas().catch(() => null);
  return (
    <PainelDuplo
      lista={
        <>
          <div className={s.cabecaLista}><h1 className={s.titulo}>Conversas</h1></div>
          {conversas ? <ListaConversas iniciais={conversas} /> : <ErrorState titulo="Não foi possível carregar as mensagens" texto="Atualize a página em instantes." />}
        </>
      }
    >
      {children}
    </PainelDuplo>
  );
}
