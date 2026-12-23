import Link from "next/link";
import type { ReactNode } from "react";
import { LikeButton } from "@/components/social/LikeButton";
import { IconArrowLeft, IconBell, IconCalendar, IconClock, IconComment, IconDownload, IconExternal, IconPin, IconUser, ErrorState } from "@/components/ui";
import { cx } from "@/components/ui/cx";
import { urlsDeCapas } from "./dados";
import { GerirEvento } from "./GerirEvento";
import { LembrarMe } from "./LembrarMe";
import { SeloSituacao, TileData } from "./Pecas";
import { diaSemanaSP, linkMapa, rotuloQuando, situacao, type Evento } from "./tipos";
import type { ResumoReacoes } from "@/features/interacoes/reacoes-tipos";
import s from "./eventos.module.css";

const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Detalhe do evento. Descrição e link são texto simples (React escapa); o link só chega aqui se for https. */
export type InteracoesDoEvento = { curtido: boolean; curtidas: number; comentarios: number; reacoes?: ResumoReacoes };

export async function DetalheEvento({ evento: e, eu, interacoes, comentarios }: {
  evento: Evento; eu: { id: string; admin: boolean };
  /** Reações e comentários do post do evento no feed (mesmos do post: o evento e o post são a mesma conversa). */
  interacoes?: InteracoesDoEvento; comentarios?: ReactNode;
}) {
  const agora = new Date();
  const sit = situacao(e, agora);
  const bloqueado = sit === "cancelado" ? "cancelado" : sit === "encerrado" ? "encerrado" : null;
  const capas = await urlsDeCapas([e.capa?.path]);
  const capaUrl = e.capa ? capas.get(e.capa.path) : undefined;
  const souCriador = e.organizador?.id === eu.id;

  const lembrete = !bloqueado ? (
    <LembrarMe
      eventoId={e.id} titulo={e.titulo} diaInteiro={e.diaInteiro} instanteVespera={e.instanteVespera} instanteNoDia={e.instanteNoDia}
      inicial={e.meuLembrete} larga
    />
  ) : null;

  return (
    <div className={s.pagina}>
      <Link href="/eventos" className={s.voltar}><IconArrowLeft size={20} /> Eventos</Link>

      <header className={s.detalheCab}>
        <TileData inicio={e.inicio} cancelado={sit === "cancelado"} tamanho="grande" />
        <div style={{ minWidth: 0 }}>
          <span className={s.selo}>Evento da empresa</span>{" "}
          <SeloSituacao evento={e} agora={agora} />
          <h1 className={s.detalheTitulo}>{e.titulo}</h1>
          <p className={s.cabTexto}>{maiuscula(diaSemanaSP(e.inicio))} · {e.local}</p>
        </div>
      </header>

      {sit === "cancelado" ? <p className={cx(s.faixa, s.faixaCancelado)} role="status">Este evento foi cancelado.</p> : null}
      {sit === "encerrado" ? <p className={s.faixa} role="status">Este evento já terminou.</p> : null}

      <div className={s.grade}>
        <div className={s.principal}>
          {capaUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- URL assinada do Storage
            <img className={s.capa} src={capaUrl} alt={e.capa?.alt ?? ""} width={e.capa?.largura} height={e.capa?.altura} decoding="async" referrerPolicy="no-referrer" />
          ) : null}

          <section className={s.painel} aria-labelledby="info-titulo">
            <h2 id="info-titulo">Informações</h2>
            <dl className={s.info}>
              <div><IconClock size={20} /><span><dt>Quando</dt><dd>{rotuloQuando(e)}</dd></span></div>
              <div>
                <IconPin size={20} />
                <span>
                  <dt>Onde</dt>
                  <dd>{e.local}</dd>
                  {e.endereco ? (
                    <>
                      <dd className={s.endereco}>{e.endereco}</dd>
                      <dd>
                        <a className={s.abrirMapa} href={linkMapa(e.endereco)} target="_blank" rel="noopener noreferrer nofollow">
                          Abrir no mapa <IconExternal size={20} />
                        </a>
                      </dd>
                    </>
                  ) : null}
                </span>
              </div>
              {e.link ? (
                <div>
                  <IconExternal size={20} />
                  <span>
                    <dt>Link</dt>
                    <dd><a href={e.link} target="_blank" rel="noopener noreferrer nofollow">{new URL(e.link).host}</a></dd>
                  </span>
                </div>
              ) : null}
              {e.organizador ? (
                <div>
                  <IconUser size={20} />
                  <span><dt>Organizado por</dt><dd><Link href={`/u/${e.organizador.usuario}`}>{e.organizador.nome}</Link></dd></span>
                </div>
              ) : null}
            </dl>
          </section>

          {e.descricao ? (
            <section className={s.painel} aria-labelledby="desc-titulo">
              <h2 id="desc-titulo">Sobre o evento</h2>
              <p className={s.descricao}>{e.descricao}</p>
            </section>
          ) : null}

          <div className={s.lembreteMobile}>{lembrete}</div>

          {e.postId && interacoes ? (
            <>
              <div className={s.interacoes}>
                <LikeButton inicial={interacoes.curtido} total={interacoes.curtidas} postId={e.postId} reacoes={interacoes.reacoes} />
                <a href="#comentarios" className={s.comentarLink} aria-label={`${interacoes.comentarios} comentários, ir para a conversa`}>
                  <IconComment size={20} /> <span aria-hidden="true">{interacoes.comentarios}</span>
                </a>
              </div>
              {comentarios}
            </>
          ) : null}
        </div>

        <aside className={s.rail} aria-label="Lembretes e ações">
          <section className={cx(s.painel, s.lembreteDesktop)} aria-labelledby="lembretes-titulo">
            <h2 id="lembretes-titulo">Lembretes</h2>
            {lembrete}
            <p className={s.total} style={{ marginTop: 10 }}>
              <IconBell size={20} style={{ width: 14, height: 14, verticalAlign: "-2px" }} />{" "}
              <strong>{e.totalLembretes}</strong> {e.totalLembretes === 1 ? "pessoa marcou lembrete" : "pessoas marcaram lembrete"}
            </p>
            <p className={s.privado}>Só o total aparece. Ninguém vê quem marcou.</p>
          </section>

          {sit !== "cancelado" && sit !== "encerrado" ? (
            <section className={s.painel} aria-labelledby="agenda-titulo">
              <h2 id="agenda-titulo">Agenda pessoal</h2>
              <a href={`/eventos/${e.id}/ics`} className={s.botao} download><IconDownload size={20} /> Adicionar ao calendário (.ics)</a>
            </section>
          ) : null}

          {e.podeGerir ? <GerirEvento id={e.id} titulo={e.titulo} cancelado={sit === "cancelado"} souCriador={souCriador} souAdmin={eu.admin} /> : null}

          {e.postId ? (
            <section className={s.painel}>
              <p><IconCalendar size={20} style={{ width: 14, height: 14, verticalAlign: "-2px" }} /> <Link href={`/post/${e.postId}`}>Ver a publicação no feed</Link></p>
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

export function EventoIndisponivel() {
  return (
    <div className={s.pagina}>
      <Link href="/eventos" className={s.voltar}><IconArrowLeft size={20} /> Eventos</Link>
      <ErrorState titulo="Este evento não está mais disponível" texto="Ele pode ter sido removido ou já passou da data de retenção." />
    </div>
  );
}
