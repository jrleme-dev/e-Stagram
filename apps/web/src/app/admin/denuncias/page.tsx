import type { Metadata } from "next";
import Link from "next/link";
import { Badge, EmptyState, ErrorState } from "@/components/ui";
import { quandoAbsoluto } from "@/features/feed/tempo";
import { VerDenunciado } from "@/features/instants/VerDenunciado";
import { VerRecorte } from "@/features/governanca/VerRecorte";
import { ResolverDenuncia } from "@/features/governanca/ResolverDenuncia";
import { listarDenuncias } from "@/features/governanca/dados";
import { ROTULO_ALVO, ROTULO_MOTIVO, type DenunciaAdmin } from "@/features/governanca/tipos";
import s from "@/features/governanca/governanca.module.css";
import { exigirMembro } from "@/lib/sessao";

export const metadata: Metadata = { title: "Denúncias" };

const ABAS = [
  { id: "aberta", rotulo: "Abertas" },
  { id: "procedente", rotulo: "Procedentes" },
  { id: "improcedente", rotulo: "Improcedentes" },
] as const;

function Alvo({ d }: { d: DenunciaAdmin }) {
  if (d.tipo === "perfil") {
    return <p>Perfil de <strong>{d.alvo_nome}</strong> <span className={s.meta}>@{d.alvo_usuario}</span>{d.trecho ? <q className={s.trecho} style={{ display: "block", marginTop: 8 }}>{d.trecho}</q> : null}</p>;
  }
  if (d.tipo === "instant") {
    return (
      <>
        <p>Instant de <strong>{d.alvo_nome}</strong> <span className={s.meta}>@{d.alvo_usuario}</span></p>
        {d.removido ? <p className={s.removido}>Conteúdo já removido ou expirado.</p> : <><p className={s.trecho}>Legenda: {d.trecho}</p><VerDenunciado id={d.alvo_id} /></>}
      </>
    );
  }
  if (d.tipo === "mensagem") {
    return (
      <>
        <p>Mensagem de <strong>{d.alvo_nome}</strong> <span className={s.meta}>@{d.alvo_usuario}</span></p>
        {d.removido ? <p className={s.removido}>Recorte indisponível (expirou ou foi apagado).</p> : <VerRecorte denuncia={d.id} />}
      </>
    );
  }
  return (
    <>
      <p>
        {ROTULO_ALVO[d.tipo]} de <strong>{d.alvo_nome}</strong> <span className={s.meta}>@{d.alvo_usuario}</span>
        {d.post_id && !d.removido ? <> · <Link href={`/post/${d.post_id}`}>abrir</Link></> : null}
      </p>
      {d.removido ? <p className={s.removido}>Conteúdo já removido.</p> : <p className={s.trecho}>{d.trecho}</p>}
    </>
  );
}

export default async function Denuncias({ searchParams }: PageProps<"/admin/denuncias">) {
  await exigirMembro({ admin: true, proxima: "/admin/denuncias" });
  const sp = await searchParams;
  const um = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  const status = ABAS.find((a) => a.id === um(sp.status))?.id ?? "aberta";
  const cursor = um(sp.cursor);
  const resultado = await listarDenuncias(status, cursor).catch(() => null);

  return (
    <main id="conteudo" className={s.admin}>
      <h1 className={s.titulo}>Denúncias</h1>
      <nav className={s.filtros} aria-label="Filtrar por situação">
        {ABAS.map((a) => (
          <Link key={a.id} href={`/admin/denuncias?status=${a.id}`} aria-current={a.id === status ? "page" : undefined}>{a.rotulo}</Link>
        ))}
      </nav>

      {resultado === null ? (
        <ErrorState titulo="Não foi possível carregar as denúncias" />
      ) : resultado.linhas.length === 0 ? (
        <EmptyState titulo={status === "aberta" ? "Nenhuma denúncia aberta" : "Nada por aqui"} texto={status === "aberta" ? "Tudo em dia." : undefined} />
      ) : (
        <ul className={s.lista}>
          {resultado.linhas.map((d) => (
            <li key={d.id} className={s.cartao}>
              <p>
                <Badge>{ROTULO_MOTIVO[d.motivo] ?? d.motivo}</Badge>{" "}
                <span className={s.meta}>
                  por {d.denunciante ? `@${d.denunciante}` : "pessoa que saiu"} · <time dateTime={d.criada_em}>{quandoAbsoluto(d.criada_em)}</time>
                  {d.status === "aberta" && d.abertas > 1 ? ` · ${d.abertas} denúncias abertas neste alvo` : ""}
                </span>
              </p>
              <Alvo d={d} />
              {d.detalhe ? <p className={s.meta}>Detalhe: {d.detalhe}</p> : null}
              {d.status === "aberta" ? (
                <ResolverDenuncia id={d.id} tipo={d.tipo} />
              ) : (
                <p className={s.meta}>
                  {d.status === "procedente" ? "Procedente" : "Improcedente"}
                  {d.resolvida_em ? ` em ${quandoAbsoluto(d.resolvida_em)}` : ""}: {d.resolucao}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
      {resultado?.proximo ? (
        <p className={s.rodapePagina}><Link href={`/admin/denuncias?status=${status}&cursor=${resultado.proximo}`}>Ver mais antigas</Link></p>
      ) : null}
    </main>
  );
}
