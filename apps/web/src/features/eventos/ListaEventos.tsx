import Link from "next/link";
import { EmptyState, ErrorState, IconBell, IconCalendarStar, IconPlus } from "@/components/ui";
import { cx } from "@/components/ui/cx";
import { listarEventos, meusLembretes, souOrganizador, urlsDeCapas } from "./dados";
import { LembrarMe } from "./LembrarMe";
import { MetaEvento, SeloSituacao, TileData } from "./Pecas";
import { agruparPorMes, rotuloInstante, situacao, type AbaEventos, type ResumoEvento } from "./tipos";
import s from "./eventos.module.css";

export function abaDaUrl(bruto: string | string[] | undefined): AbaEventos {
  const v = Array.isArray(bruto) ? bruto[0] : bruto;
  return v === "passados" ? "passados" : "proximos";
}

function Cartao({ e, agora }: { e: ResumoEvento; agora: Date }) {
  const sit = situacao(e, agora);
  const bloqueado = sit === "cancelado" ? "cancelado" : sit === "encerrado" ? "encerrado" : null;
  return (
    <li className={cx(s.cartao, sit === "cancelado" && s.cartaoCancelado)}>
      <TileData inicio={e.inicio} cancelado={sit === "cancelado"} />
      <div className={s.cartaoCorpo}>
        <h3 className={s.cartaoTitulo}><Link href={`/eventos/${e.id}`}>{e.titulo}</Link></h3>
        <SeloSituacao evento={e} agora={agora} />
        <MetaEvento inicio={e.inicio} fim={e.fim} diaInteiro={e.diaInteiro} local={e.local} />
        {e.trecho ? <p className={s.texto} style={{ fontSize: 14, overflowWrap: "anywhere" }}>{e.trecho}</p> : null}
        {!bloqueado ? (
          <div className={s.acoes}>
            <LembrarMe
              eventoId={e.id} titulo={e.titulo} diaInteiro={e.diaInteiro} instanteVespera={e.instanteVespera} instanteNoDia={e.instanteNoDia}
              inicial={e.meuLembrete} pequeno
            />
          </div>
        ) : null}
      </div>
    </li>
  );
}

/** Página de Eventos: abas Próximos/Passados, destaque do próximo evento e rail com "Meus lembretes". */
export async function ListaEventos({ aba }: { aba: AbaEventos }) {
  const [lista, meus, organizador, ] = await Promise.all([
    listarEventos(aba).catch(() => null),
    meusLembretes().catch(() => []),
    souOrganizador(),
  ]);
  if (!lista) return <ErrorState titulo="Não foi possível carregar os eventos" texto="Atualize a página em instantes." />;

  const agora = new Date();
  const capas = await urlsDeCapas(lista.map((e) => e.capaPath));
  const destaque = aba === "proximos" ? lista.find((e) => situacao(e, agora) === "andamento") ?? lista.find((e) => e.estado === "ativo") : undefined;
  const demais = destaque ? lista.filter((e) => e.id !== destaque.id) : lista;
  const grupos = agruparPorMes(demais);
  const urlDestaque = destaque?.capaPath ? capas.get(destaque.capaPath) : undefined;

  return (
    <div className={s.pagina}>
      <header className={s.cab}>
        <div>
          <h1 className={s.cabTitulo}>Eventos</h1>
          <p className={s.cabTexto}>Os eventos da empresa num só lugar. Toque em “Lembrar-me” para ser avisado.</p>
        </div>
        {organizador ? <Link href="/eventos/novo" className={cx(s.botao, s.primario)}><IconPlus size={20} /> Novo evento</Link> : null}
      </header>

      <nav className={s.segmento} aria-label="Período">
        <Link href="/eventos" aria-current={aba === "proximos" ? "page" : undefined}>Próximos</Link>
        <Link href="/eventos?aba=passados" aria-current={aba === "passados" ? "page" : undefined}>Passados</Link>
      </nav>

      <div className={s.grade}>
        <div className={s.principal}>
          {lista.length === 0 ? (
            <EmptyState
              icone={<IconCalendarStar />}
              titulo={aba === "proximos" ? "Nenhum evento por enquanto" : "Nenhum evento passado"}
              texto={aba === "proximos" ? "Quando um organizador publicar um evento, ele aparece aqui e no feed Geral." : "Eventos encerrados ficam aqui por 30 dias."}
            />
          ) : null}

          {destaque ? (
            <section className={s.heroi} aria-label="Próximo evento">
              {urlDestaque ? (
                // eslint-disable-next-line @next/next/no-img-element -- URL assinada do Storage
                <img className={s.capa} src={urlDestaque} alt="" loading="eager" decoding="async" referrerPolicy="no-referrer" />
              ) : null}
              <div className={s.heroiLinha}>
                <TileData inicio={destaque.inicio} tamanho="grande" />
                <div className={s.heroiCorpo}>
                  <span className={s.selo}>{situacao(destaque, agora) === "andamento" ? "Em andamento" : "Próximo evento"}</span>
                  <h2 className={s.heroiTitulo}><Link href={`/eventos/${destaque.id}`}>{destaque.titulo}</Link></h2>
                  <MetaEvento inicio={destaque.inicio} fim={destaque.fim} diaInteiro={destaque.diaInteiro} local={destaque.local} />
                </div>
              </div>
              <div className={s.acoes}>
                <LembrarMe
                  eventoId={destaque.id} titulo={destaque.titulo} diaInteiro={destaque.diaInteiro} instanteVespera={destaque.instanteVespera}
                  instanteNoDia={destaque.instanteNoDia} inicial={destaque.meuLembrete}
                />
                <Link href={`/eventos/${destaque.id}`} className={s.botao}>Ver detalhes</Link>
              </div>
            </section>
          ) : null}

          {grupos.map((g) => (
            <section key={g.mes} aria-label={g.mes}>
              <h2 className={s.mes}>{g.mes}</h2>
              <ul className={s.lista}>
                {g.itens.map((e) => <Cartao key={e.id} e={e} agora={agora} />)}
              </ul>
            </section>
          ))}
        </div>

        <aside className={s.rail} aria-label="Lembretes">
          <section className={s.painel} aria-labelledby="meus-lembretes">
            <h2 id="meus-lembretes">Meus lembretes</h2>
            {meus.length === 0 ? (
              <p>Você ainda não marcou nenhum lembrete.</p>
            ) : (
              <ul className={s.meusLista}>
                {meus.slice(0, 8).map((m) => (
                  <li key={m.eventoId}>
                    <Link href={`/eventos/${m.eventoId}`}>
                      <strong>{m.titulo}</strong>
                      <small>
                        <IconBell size={20} style={{ width: 12, height: 12, verticalAlign: "-1px" }} />{" "}
                        {m.lembrete.vespera ? "Véspera" : ""}{m.lembrete.vespera && m.lembrete.noDia ? " e " : ""}{m.lembrete.noDia ? "No dia" : ""}
                        {" · "}{rotuloInstante(m.lembrete.vespera ? m.instanteVespera : m.instanteNoDia)}
                      </small>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className={s.painel} aria-labelledby="como-funciona">
            <h2 id="como-funciona">Como funcionam os lembretes</h2>
            <p>Na véspera, avisamos às 17h. No dia, uma hora antes (eventos de dia inteiro, às 8h).</p>
            <p>O aviso chega no sino e, se você ligou, no celular. Ninguém vê quem marcou lembrete.</p>
          </section>
        </aside>
      </div>
    </div>
  );
}
