import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, ErrorState } from "@/components/ui";
import { listarParaEditor, souEditor } from "@/features/agenda/dados";
import { NovaEdicao } from "@/features/agenda/NovaEdicao";
import { dataCurta } from "@/features/agenda/tipos";
import s from "@/features/agenda/agenda.module.css";
import { exigirMembro } from "@/lib/sessao";

export const metadata: Metadata = { title: "Gerenciar Agenda" };

// Só editores da Agenda (e admin com 2FA) entram; os demais veem a mesma página "não encontrada" de uma rota que não existe.
export default async function EditorAgendaPage() {
  await exigirMembro({ proxima: "/agenda/editor" });
  if (!(await souEditor())) notFound();
  const lista = await listarParaEditor().catch(() => null);
  return (
    <div className={s.pagina}>
      <h1 className={s.tituloPagina}>Gerenciar Agenda</h1>
      <p className={s.texto}><Link href="/agenda">Voltar para a Agenda</Link></p>
      <NovaEdicao />
      <section className={s.painel} aria-labelledby="edicoes-editor">
        <h2 id="edicoes-editor">Edições e rascunhos</h2>
        {lista === null ? (
          <ErrorState titulo="Não foi possível carregar as edições" texto="Atualize a página em instantes." />
        ) : lista.length === 0 ? (
          <p className={s.texto}>Nenhuma edição ainda.</p>
        ) : (
          <ul className={s.edicoes}>
            {lista.map((l) => (
              <li key={l.id}>
                <Link href={l.estado === "rascunho" ? `/agenda/editor/${l.id}` : `/agenda/${l.id}`} className={s.linhaEdicao}>
                  <span><strong>{l.titulo}</strong><small>{dataCurta(l.data)} · {l.tipo === "especial" ? "Especial" : "Diária"}{l.criadaPor ? ` · ${l.criadaPor}` : ""}</small></span>
                  <Badge tom={l.estado === "rascunho" ? "warning" : "success"}>{l.estado === "rascunho" ? "Rascunho" : "Publicada"}</Badge>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
