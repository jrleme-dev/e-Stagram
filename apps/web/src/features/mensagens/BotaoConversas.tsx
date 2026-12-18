"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CountBadge, IconChat } from "@/components/ui";
import { useMensagensNaoLidas } from "./ContadorMensagens";
import s from "./mensagens.module.css";

// Botão flutuante das conversas (acima do botão de sugestão). Some nas telas de conversa, onde cobriria o campo de texto.
export function BotaoConversas() {
  const caminho = usePathname();
  const { n } = useMensagensNaoLidas();
  if (caminho.startsWith("/mensagens")) return null;
  return (
    <Link href="/mensagens" className={s.fabConversas}>
      <IconChat size={20} />
      <span className={s.fabRotulo}>Conversas</span>
      <span className="sr-only">Abrir conversas</span>
      <span className={s.fabBadge}><CountBadge n={n} rotulo="mensagens não lidas" /></span>
    </Link>
  );
}
