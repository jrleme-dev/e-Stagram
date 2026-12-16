import type { Metadata } from "next";
import { Banner, Card } from "@/components/ui";
import { FormManutencao } from "@/features/governanca/FormManutencao";
import s from "@/features/acesso/acesso.module.css";
import { exigirMembro } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export const metadata: Metadata = { title: "Manutenção" };

type Estado = { ativa: boolean; alterado_em: string; alterado_por_usuario: string | null };
const fmt = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

// Esta página e o login/2FA continuam abertos com a manutenção ligada, para dar para desligar (ver proxy.ts).
export default async function Manutencao() {
  await exigirMembro({ admin: true, proxima: "/admin/manutencao" });
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("admin_estado_manutencao");
  const atual = ((data ?? []) as Estado[])[0];

  return (
    <main id="conteudo" className={s.admin}>
      <h1 className={s.titulo}>Manutenção</h1>
      {error || !atual ? (
        <Banner tom="warning">Não foi possível ler o estado agora. Tente de novo.</Banner>
      ) : (
        <Card style={{ padding: "var(--space-5)" }}>
          <h2 className={s.titulo} style={{ marginBottom: "var(--space-2)" }}>
            {atual.ativa ? "Manutenção ativada" : "Site no ar"}
          </h2>
          <p className={s.texto} style={{ marginBottom: "var(--space-3)" }}>
            {atual.ativa ? "Ativada" : "Última alteração"} em {fmt.format(new Date(atual.alterado_em))}
            {atual.alterado_por_usuario ? <> por @{atual.alterado_por_usuario}</> : null}.
            {" "}Ligada, todo o site e o app mostram a tela de atualização (com o jogo) e respondem 503; só esta página, o login e o 2FA seguem abertos para você desativar.
            A mudança leva até 10 segundos para valer em todo lugar.
          </p>
          <FormManutencao ativa={atual.ativa} />
        </Card>
      )}
      <p className={s.texto}>
        Chave de emergência: a variável <code>MANUTENCAO=1</code> na Vercel (com redeploy) liga a manutenção mesmo com o banco fora do ar e não pode ser desligada por aqui.
      </p>
    </main>
  );
}
