import Link from "next/link";
import { Avatar, ErrorState } from "@/components/ui";
import { IconCamera, IconChevronDown, IconChevronRight, IconClock, IconEye, IconEyeOff, IconLock, IconMute, IconSend, IconCheck } from "@/components/ui/icons";
import { BotaoSilenciar } from "./BotaoSilenciar";
import { emojiDaReacao, rotuloDaReacao, type InstantEnviado, type InstantRecebido, type InstantSilenciado } from "./tipos";
import s from "./instants.module.css";

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

function Vazio({ icone, titulo, texto }: { icone: React.ReactNode; titulo: string; texto: string }) {
  return (
    <div className={s.vazio}>
      {icone}
      <h3>{titulo}</h3>
      <p>{texto}</p>
    </div>
  );
}

function Falha({ titulo }: { titulo: string }) {
  return <ErrorState titulo={titulo} texto="Não foi possível carregar agora. Isso não quer dizer que a lista esteja vazia." acao={<Link href="/instants" className={s.linkBotao}>Tentar de novo</Link>} />;
}

// Nenhum cartão mostra foto, miniatura ou legenda de Instant recebido: o conteúdo só sai depois da confirmação explícita.
function CartaoRecebido({ i }: { i: InstantRecebido }) {
  return (
    <li>
      <article className={s.recebido} aria-label={`Instant de ${i.autorNome}`}>
        <div className={s.pessoa}>
          <span className={s.halo}><Avatar nome={i.autorNome} usuario={i.autorUsuario} size={46} /></span>
          <div className={s.identidade}>
            <strong>{i.autorNome}</strong>
            <span>@{i.autorUsuario} · {i.quando}</span>
          </div>
          <span className={s.novo}><i className={s.ponto} aria-hidden="true" />Novo</span>
        </div>
        <div className={s.metadados}>
          <span><IconEyeOff size={20} />Visualização única</span>
          <span><IconClock size={20} />{i.expiraQuando[0].toUpperCase() + i.expiraQuando.slice(1)}</span>
        </div>
        <div className={s.acoesCartao}>
          {/* prefetch desligado: abrir um Instant nunca pode acontecer por pré-carregamento (e esta rota só confirma). */}
          <Link href={`/instants/ver/${i.id}`} prefetch={false} className={`${s.linkBotao} ${s.primario}`}><IconEye size={20} />Ver Instant</Link>
          <BotaoSilenciar usuario={i.autorUsuario} nome={i.autorNome} variante="icone" />
        </div>
      </article>
    </li>
  );
}

function CartaoEnviado({ i }: { i: InstantEnviado }) {
  const total = i.destinatarios;
  const pct = total > 0 ? Math.min(100, (i.vistos / total) * 100) : 0;
  return (
    <li>
      <article className={s.enviado}>
        <div className={s.envCabeca}>
          <span className={s.envSimbolo}><IconSend size={20} /></span>
          <div>
            <h3 className={s.envTitulo}>{i.legenda ?? "Sem legenda"}</h3>
            <div className={s.envMeta}>
              <span>{i.quando}</span>
              <span><IconClock size={20} />{i.expiraQuando[0].toUpperCase() + i.expiraQuando.slice(1)}</span>
            </div>
          </div>
        </div>
        <div className={s.estado}>
          <strong>{i.vistos} de {total} {total === 1 ? "visualização" : "visualizações"}</strong>
          <span>{i.reacoes > 0 ? plural(i.reacoes, "reação", "reações") : "Sem reações"}</span>
        </div>
        <div className={s.barra} role="progressbar" aria-label="Visualizações" aria-valuemin={0} aria-valuemax={total} aria-valuenow={Math.min(i.vistos, total)}>
          <span style={{ width: `${pct}%` }} />
        </div>
        <details className={s.destinos} open={total === 1}>
          <summary>Destinatários ({total}) <IconChevronDown size={20} /></summary>
          {i.quem.map((d) => (
            <div key={d.usuario} className={s.destinatario}>
              <Avatar nome={d.nome} usuario={d.usuario} size={32} />
              <div className={s.identidade}>
                <strong>{d.nome}</strong>
                <span>@{d.usuario}</span>
              </div>
              <span className={s.statusDest} data-visto={d.visto ? "" : undefined}>
                {d.reacao ? (
                  <><span role="img" aria-label={rotuloDaReacao(d.reacao) ?? "reação"}>{emojiDaReacao(d.reacao)}</span> Reagiu</>
                ) : d.visto ? (
                  <><IconCheck size={20} />Viu {d.vistoQuando}</>
                ) : (
                  <><IconClock size={20} />Ainda não viu</>
                )}
              </span>
            </div>
          ))}
        </details>
      </article>
    </li>
  );
}

export function Central({ recebidos, enviados, silenciados }: { recebidos: InstantRecebido[] | null; enviados: InstantEnviado[] | null; silenciados: InstantSilenciado[] | null }) {
  return (
    <div className={s.pagina}>
      <header className={s.heroi}>
        <div>
          <h1 className={s.heroiTitulo}>Instants</h1>
          <p className={s.heroiTexto}>Compartilhe uma foto do momento com quem também segue você.</p>
          <ul className={s.fatos}>
            <li><IconEye size={20} />Uma única visualização</li>
            <li><IconClock size={20} />Disponível por até 24 h</li>
          </ul>
        </div>
        <Link href="/instants/novo" className={`${s.linkBotao} ${s.primario}`}><IconCamera size={20} />Enviar Instant</Link>
      </header>

      <div className={s.colunas}>
        <section className={s.coluna} aria-labelledby="titulo-recebidos">
          <div className={s.secaoTitulo}>
            <h2 id="titulo-recebidos">Para você</h2>
            {recebidos ? <span className={s.contagem}>{plural(recebidos.length, "pendente", "pendentes")}</span> : null}
          </div>
          {recebidos === null ? (
            <Falha titulo="Não foi possível carregar os Instants recebidos" />
          ) : recebidos.length === 0 ? (
            <Vazio icone={<IconEyeOff size={24} />} titulo="Nenhum Instant esperando" texto="Quando alguém que você segue e que segue você enviar um Instant, ele aparece aqui." />
          ) : (
            <ul className={s.lista}>{recebidos.map((i) => <CartaoRecebido key={i.id} i={i} />)}</ul>
          )}

          <div className={`${s.painel} ${s.privacidade}`}>
            <IconLock size={20} />
            <div>
              <h3>Veja no seu tempo</h3>
              <p>A foto só será revelada quando você confirmar a abertura. Não compartilhe sem permissão.</p>
            </div>
          </div>

          {silenciados === null ? (
            <p className={s.erro} role="alert">Não foi possível carregar os silenciados. <Link href="/instants">Tentar de novo</Link></p>
          ) : (
            <details className={`${s.painel} ${s.silenciados}`}>
              <summary>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><IconMute size={20} />Gerenciar silenciados</span>
                <span className={s.contagem}>{silenciados.length} <IconChevronRight size={20} /></span>
              </summary>
              <div>
                {silenciados.length === 0 ? (
                  <p className={s.dica}>Você não silenciou ninguém.</p>
                ) : (
                  <>
                    <p className={s.dica}>Você não recebe Instants novos destas pessoas e elas não sabem. Os que já foram escondidos continuam escondidos.</p>
                    {silenciados.map((p) => (
                      <div key={p.usuario} className={s.destinatario}>
                        <Avatar nome={p.nome} usuario={p.usuario} size={32} />
                        <div className={s.identidade}>
                          <strong>{p.nome}</strong>
                          <span>@{p.usuario}</span>
                        </div>
                        <BotaoSilenciar usuario={p.usuario} nome={p.nome} silenciado />
                      </div>
                    ))}
                  </>
                )}
              </div>
            </details>
          )}
        </section>

        <section className={s.coluna} aria-labelledby="titulo-enviados">
          <div className={s.secaoTitulo}>
            <h2 id="titulo-enviados">Enviados por você</h2>
            {enviados ? <span className={s.contagem}>{plural(enviados.length, "ativo", "ativos")}</span> : null}
          </div>
          {enviados === null ? (
            <Falha titulo="Não foi possível carregar os Instants enviados" />
          ) : enviados.length === 0 ? (
            <Vazio icone={<IconSend size={24} />} titulo="Nenhum Instant ativo" texto="Seus envios aparecem aqui por até 24 horas. Depois disso, somem." />
          ) : (
            <ul className={s.lista}>{enviados.map((i) => <CartaoEnviado key={i.id} i={i} />)}</ul>
          )}
        </section>
      </div>

      <footer className={s.rodapeLegal}>
        <span>Rede interna, independente e voluntária.</span>
        <Link href="/termos">Termo de uso</Link>
        <Link href="/privacidade">Privacidade</Link>
      </footer>
    </div>
  );
}
