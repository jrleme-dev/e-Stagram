import type { Metadata } from "next";
import { Card, EmptyState, ErrorState } from "@/components/ui";
import s from "@/features/feedback/feedback.module.css";
import { ROTULO_STATUS, ROTULO_TIPO, type MeuTicket } from "@/features/feedback/tipos";
import { quandoAbsoluto } from "@/features/feed/tempo";
import { exigirMembro } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export const metadata: Metadata = { title: "Meus avisos" };

export default async function MeusAvisos() {
  await exigirMembro({ proxima: "/sugestoes" });
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("meus_tickets", { p_limite: 50 });
  const lista = (data ?? []) as MeuTicket[];
  return (
    <Card>
      <h1 style={{ fontSize: "var(--text-heading-lg-size)", lineHeight: "var(--text-heading-lg-line)", fontWeight: 700, marginBottom: "var(--space-4)" }}>
        Meus avisos
      </h1>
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
