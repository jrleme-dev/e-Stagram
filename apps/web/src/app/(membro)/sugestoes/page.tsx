import type { Metadata } from "next";
import { Card, EmptyState, ErrorState } from "@/components/ui";
import { NovoAviso } from "@/features/feedback/NovoAviso";
import s from "@/features/feedback/feedback.module.css";
import { ROTULO_STATUS, ROTULO_TIPO, type MeuTicket } from "@/features/feedback/tipos";
import { quandoAbsoluto } from "@/features/feed/tempo";
import { exigirMembro } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export const metadata: Metadata = { title: "Sugestões e problemas" };

export default async function MeusAvisos() {
  await exigirMembro({ proxima: "/sugestoes" });
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("meus_tickets", { p_limite: 50 });
  const lista = (data ?? []) as MeuTicket[];
  return (
    <Card>
      <div className={s.cabeca}>
        <h1 style={{ fontSize: "var(--text-heading-xl-size)", lineHeight: "var(--text-heading-xl-line)", fontWeight: 750, margin: 0 }}>Sugestões e problemas</h1>
        <NovoAviso />
      </div>
      {error ? (
        <ErrorState titulo="Não foi possível carregar seus avisos" />
      ) : lista.length === 0 ? (
        <EmptyState titulo="Você ainda não enviou nada" />
      ) : (
        <ul className={s.lista}>
          {lista.map((t) => (
            <li key={t.id} className={s.item}>
              <strong>{t.titulo}</strong>
              <span className={s.meta}>{ROTULO_TIPO[t.tipo]} · {ROTULO_STATUS[t.status]} · {quandoAbsoluto(t.criado_em)}</span>
              {t.nota_admin ? <p className={s.nota}>{t.nota_admin}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
