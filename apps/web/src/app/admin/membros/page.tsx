import type { Metadata } from "next";
import Link from "next/link";
import { Button, EmptyState, ErrorState, Input } from "@/components/ui";
import { AcoesMembro } from "@/features/governanca/AcoesMembro";
import { listarMembros, listarPedidosSenha } from "@/features/governanca/dados";
import { quandoRelativo } from "@/features/feed/tempo";
import { STATUS_MEMBRO } from "@/features/governanca/tipos";
import s from "@/features/governanca/governanca.module.css";
import { exigirMembro } from "@/lib/sessao";

export const metadata: Metadata = { title: "Membros" };

export default async function Membros({ searchParams }: PageProps<"/admin/membros">) {
  await exigirMembro({ admin: true, proxima: "/admin/membros" });
  const sp = await searchParams;
  const um = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  const q = (um(sp.q) ?? "").slice(0, 40);
  const [resultado, pedidos] = await Promise.all([listarMembros(q, um(sp.cursor)).catch(() => null), listarPedidosSenha().catch(() => [])]);
  const agora = new Date();
  const base = q ? `/admin/membros?q=${encodeURIComponent(q)}&` : "/admin/membros?";

  return (
    <main id="conteudo" className={s.admin}>
      <h1 className={s.titulo}>Membros</h1>
      {pedidos.length > 0 ? (
        <section aria-labelledby="pedidos-senha" className={s.rolagem}>
          <h2 id="pedidos-senha" className={s.meta} style={{ fontWeight: 600 }}>Pedidos de troca de senha ({pedidos.length})</h2>
          <ul>
            {pedidos.map((p) => (
              <li key={p.perfil_id}>
                <Link href={`/admin/membros?q=${encodeURIComponent(p.usuario)}`}><strong>{p.nome}</strong> @{p.usuario}</Link>
                <span className={s.meta}> · pediu {quandoRelativo(p.criado_em, agora)}. Confirme por outro canal que é a pessoa e use &quot;Liberar troca de senha&quot;.</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <form role="search" className={s.busca} action="/admin/membros">
        <div><Input label="Buscar por nome, @usuário ou e-mail" name="q" type="search" defaultValue={q} maxLength={40} autoComplete="off" /></div>
        <Button type="submit" variant="secondary">Buscar</Button>
      </form>

      {resultado === null ? (
        <ErrorState titulo="Não foi possível carregar os membros" />
      ) : resultado.linhas.length === 0 ? (
        <EmptyState titulo="Ninguém encontrado" />
      ) : (
        <div className={s.rolagem}>
          <table className={s.tabela}>
            <caption className={s.meta} style={{ textAlign: "left", marginBottom: 8 }}>O e-mail só aparece para a administração.</caption>
            <thead>
              <tr><th scope="col">Pessoa</th><th scope="col">Situação</th><th scope="col">Posts</th><th scope="col">Denúncias abertas</th><th scope="col">Ações</th></tr>
            </thead>
            <tbody>
              {resultado.linhas.map((m) => (
                <tr key={m.id}>
                  <td>
                    <strong>{m.nome}</strong> <span className={s.meta}>@{m.usuario}{m.papel === "admin" ? " · admin" : ""}</span>
                    <br /><span className={s.meta}>{m.anonimizado ? "e-mail anonimizado" : m.email}</span>
                  </td>
                  <td>{STATUS_MEMBRO[m.status] ?? m.status}{m.anonimizado ? " · anonimizado" : ""}</td>
                  <td>{m.posts}</td>
                  <td>{m.denuncias_abertas}</td>
                  <td><AcoesMembro membro={m} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {resultado?.proximo ? <p className={s.rodapePagina}><Link href={`${base}cursor=${resultado.proximo}`}>Ver mais</Link></p> : null}
    </main>
  );
}
