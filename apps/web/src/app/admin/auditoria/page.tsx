import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, ErrorState } from "@/components/ui";
import { quandoAbsoluto } from "@/features/feed/tempo";
import { listarAuditoria } from "@/features/governanca/dados";
import s from "@/features/governanca/governanca.module.css";
import { exigirMembro } from "@/lib/sessao";

export const metadata: Metadata = { title: "Auditoria" };

const ROTULO_ACAO: Record<string, string> = {
  cadastro_concluido: "Cadastro concluído",
  convite_criado: "Convite criado",
  convite_reemitido: "Convite reemitido",
  convite_revogado: "Convite revogado",
  denuncia_resolvida: "Denúncia resolvida",
  post_removido_admin: "Post removido pela administração",
  comentario_removido_admin: "Comentário removido pela administração",
  membro_suspenso: "Membro suspenso",
  membro_reativado: "Membro reativado",
  membro_desativado: "Membro desativado",
  membro_anonimizado: "Membro anonimizado",
  membro_apagado: "Membro apagado",
  conta_excluida_pelo_titular: "Conta excluída pelo próprio titular",
  manutencao_ativada: "Manutenção ativada",
  manutencao_desativada: "Manutenção desativada",
  ticket_atualizado: "Ticket atualizado",
  troca_senha_liberada: "Troca de senha liberada pela administração",
  senha_redefinida_por_codigo: "Senha redefinida com código",
};

export default async function Auditoria({ searchParams }: PageProps<"/admin/auditoria">) {
  await exigirMembro({ admin: true, proxima: "/admin/auditoria" });
  const sp = await searchParams;
  const bruto = typeof sp.antes === "string" && /^\d{1,15}$/.test(sp.antes) ? Number(sp.antes) : null;
  const resultado = await listarAuditoria(bruto).catch(() => null);

  return (
    <main id="conteudo" className={s.admin}>
      <h1 className={s.titulo}>Auditoria</h1>
      <p className={s.meta}>Registro das ações administrativas. Ninguém altera ou apaga estas linhas, nem a administração.</p>
      {resultado === null ? (
        <ErrorState titulo="Não foi possível carregar o registro" />
      ) : resultado.linhas.length === 0 ? (
        <EmptyState titulo="Nenhum registro" />
      ) : (
        <div className={s.rolagem}>
          <table className={s.tabela}>
            <thead>
              <tr><th scope="col">Quando</th><th scope="col">Ação</th><th scope="col">Quem</th><th scope="col">Alvo</th><th scope="col">Motivo</th></tr>
            </thead>
            <tbody>
              {resultado.linhas.map((r) => (
                <tr key={r.id}>
                  <td><time dateTime={r.criado_em}>{quandoAbsoluto(r.criado_em)}</time></td>
                  <td>{ROTULO_ACAO[r.acao] ?? r.acao}</td>
                  <td>{r.ator_usuario ? `@${r.ator_usuario}` : "—"}</td>
                  <td>{r.alvo_tipo ? `${r.alvo_tipo} ${(r.alvo_id ?? "").slice(0, 8)}` : "—"}</td>
                  <td>{r.motivo ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {resultado?.proximo ? <p className={s.rodapePagina}><Link href={`/admin/auditoria?antes=${resultado.proximo}`}>Ver registros mais antigos</Link></p> : null}
    </main>
  );
}
