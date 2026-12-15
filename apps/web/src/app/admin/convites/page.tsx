import type { Metadata } from "next";
import { Banner, Card } from "@/components/ui";
import { BotaoReemitir, FormConvite } from "@/features/acesso/FormConvite";
import { revogarConvite } from "@/features/acesso/acoes";
import { Button } from "@/components/ui";
import s from "@/features/acesso/acesso.module.css";
import { exigirMembro } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export const metadata: Metadata = { title: "Convites" };

type Linha = { id: string; email: string; cargo: string | null; setor: string | null; usuario_reservado: string | null; expira_em: string; estado: string };

const ROTULO: Record<string, string> = { aberto: "Aberto", usado: "Usado", revogado: "Revogado", expirado: "Expirado" };
const fmt = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

export default async function Convites() {
  await exigirMembro({ admin: true, proxima: "/admin/convites" });
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("listar_convites");
  const convites = (data ?? []) as Linha[];

  return (
    <main id="conteudo" className={s.admin}>
      <h1 className={s.titulo}>Convites</h1>
      <Card style={{ padding: "var(--space-5)" }}>
        <h2 className={s.titulo} style={{ marginBottom: "var(--space-3)" }}>Novo convite</h2>
        <FormConvite />
      </Card>
      {error ? <Banner tom="warning">Não foi possível listar os convites.</Banner> : null}
      <div className={s.rolagem}>
        <table className={s.tabela}>
          <caption className={s.texto} style={{ textAlign: "left", marginBottom: 8 }}>Até os 200 mais recentes. Convites valem por 7 dias.</caption>
          <thead>
            <tr><th scope="col">E-mail</th><th scope="col">Estado</th><th scope="col">Expira em</th><th scope="col">Ações</th></tr>
          </thead>
          <tbody>
            {convites.map((c) => (
              <tr key={c.id}>
                <td>{c.email}{c.usuario_reservado ? <span className={s.texto}> · @{c.usuario_reservado}</span> : null}</td>
                <td>{ROTULO[c.estado] ?? c.estado}</td>
                <td>{fmt.format(new Date(c.expira_em))}</td>
                <td>
                  <div className={s.acoes}>
                    {c.estado === "aberto" || c.estado === "expirado" ? <BotaoReemitir id={c.id} /> : null}
                    {c.estado === "aberto" ? (
                      <form action={revogarConvite}>
                        <input type="hidden" name="id" value={c.id} />
                        <Button type="submit" variant="danger">Revogar</Button>
                      </form>
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
            {convites.length === 0 ? <tr><td colSpan={4}>Nenhum convite ainda.</td></tr> : null}
          </tbody>
        </table>
      </div>
    </main>
  );
}
