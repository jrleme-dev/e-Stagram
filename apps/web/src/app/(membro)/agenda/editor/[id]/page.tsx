import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EditorEdicao } from "@/features/agenda/EditorEdicao";
import { ExcluirEdicao, NovaVersao } from "@/features/agenda/ExcluirEdicao";
import { obterParaEditor, souEditor } from "@/features/agenda/dados";
import { estadoDeEdicao } from "@/features/agenda/rascunho";
import { ehUuidTexto } from "@/features/agenda/tipos";
import s from "@/features/agenda/agenda.module.css";
import { exigirMembro } from "@/lib/sessao";

export const metadata: Metadata = { title: "Editar Agenda" };

export default async function EditarEdicaoPage({ params }: PageProps<"/agenda/editor/[id]">) {
  const { id } = await params;
  await exigirMembro({ proxima: "/agenda/editor" });
  if (!ehUuidTexto(id) || !(await souEditor())) notFound();
  const edicao = await obterParaEditor(id).catch(() => null);
  if (!edicao) notFound();

  if (edicao.estado === "publicada") {
    // Publicada não se edita no lugar: o caminho é criar uma nova versão (rascunho) e substituir ao publicar.
    return (
      <div className={s.pagina}>
        <h1 className={s.tituloPagina}>{edicao.titulo}</h1>
        <p className={s.texto}>Esta edição já está publicada. Para corrigir, crie uma nova versão e substitua ao publicar.</p>
        <div className={s.barraEditor}>
          <Link href={`/agenda/${edicao.id}`} className={s.botao}>Ver como membro</Link>
          <NovaVersao id={edicao.id} />
          <span className={s.espaco} />
          <ExcluirEdicao id={edicao.id} publicada rotulo={edicao.titulo} />
        </div>
      </div>
    );
  }

  return (
    <div className={s.pagina}>
      <h1 className={s.tituloPagina}>{edicao.tipo === "especial" ? "Agenda Especial" : "Agenda Diária"} (rascunho)</h1>
      <p className={s.texto}><Link href="/agenda/editor">Voltar para as edições</Link></p>
      <EditorEdicao id={edicao.id} tipo={edicao.tipo} inicial={estadoDeEdicao(edicao)} />
      <div className={s.barraEditor}><ExcluirEdicao id={edicao.id} publicada={false} rotulo={edicao.titulo} /></div>
    </div>
  );
}
