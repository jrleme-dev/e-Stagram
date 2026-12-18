"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar, EmptyState } from "@/components/ui";
import { sondarLista } from "./acoes";
import { useMensagensNaoLidas } from "./ContadorMensagens";
import { INTERVALO_LISTA_MS, type ConversaView } from "./tipos";
import s from "./mensagens.module.css";

// A lista é atualizada por consulta a cada 30 s, só com a aba visível (sem Realtime: a sessão é cookie HttpOnly).
export function ListaConversas({ iniciais }: { iniciais: ConversaView[] }) {
  const [itens, setItens] = useState(iniciais);
  const { definir } = useMensagensNaoLidas();

  useEffect(() => {
    let parado = false;
    const checar = async () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      const novas = await sondarLista().catch(() => null);
      if (parado || !novas) return;
      setItens(novas);
      definir(novas.filter((c) => !c.silenciada).reduce((t, c) => t + c.naoLidas, 0));
    };
    const id = setInterval(() => void checar(), INTERVALO_LISTA_MS);
    document.addEventListener("visibilitychange", checar);
    return () => {
      parado = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", checar);
    };
  }, [definir]);

  if (itens.length === 0) {
    return <EmptyState titulo="Nenhuma conversa" texto="Quem você segue e também segue você pode trocar mensagens. Abra o perfil da pessoa e toque em Mensagem." />;
  }

  return (
    <ul className={s.lista}>
      {itens.map((c) => {
        const nome = c.nome ?? "Conta indisponível";
        const previa = c.ultimaRemovida ? "Mensagem apagada" : `${c.ultimaMinha ? "Você: " : ""}${c.ultimoTexto ?? ""}`;
        return (
          <li key={c.id} className={s.item} data-nova={c.naoLidas > 0 && !c.silenciada ? "" : undefined}>
            <Link href={`/mensagens/${c.id}`} className={s.link}>
              <Avatar nome={nome} size={40} usuario={c.usuario ?? undefined} perfilId={c.outroId ?? undefined} />
              <span className={s.texto}>
                <span className={s.linha}>
                  <span className={`${s.nome} ${c.indisponivel ? s.indisponivel : ""}`}>{nome}</span>
                  <span className={s.quando}>{c.quando}</span>
                </span>
                <span className={s.previa} data-nova={c.naoLidas > 0 ? "" : undefined}>{previa}</span>
                {c.naoLidas > 0 ? <span className={s.mini}>{c.silenciada ? "Silenciada · " : ""}{c.naoLidas} {c.naoLidas === 1 ? "não lida" : "não lidas"}</span> : c.silenciada ? <span className={s.mini}>Silenciada</span> : null}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
