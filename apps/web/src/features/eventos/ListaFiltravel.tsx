"use client";

import Link from "next/link";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { Button, Dialog, EmptyState, IconArrowLeft, IconArrowRight, IconCalendar, IconCalendarStar, IconSearch, IconX } from "@/components/ui";
import { cx } from "@/components/ui/cx";
import { BUSCA_MAX, diaCurto, diasComEvento, filtrarEventos, gradeDoMes, mesInicial, rotuloMes, somarMeses } from "./filtro";
import { LembrarMe } from "./LembrarMe";
import { MetaEvento, SeloSituacao, TileData } from "./Pecas";
import { agruparPorMes, dataSP, situacao, type AbaEventos, type ResumoEvento } from "./tipos";
import s from "./eventos.module.css";

const SEMANA = ["D", "S", "T", "Q", "Q", "S", "S"];
const SEMANA_EXTENSO = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];

type CalendarioProps = {
  mes: string;
  aoMudarMes: (n: number) => void;
  comEvento: Set<string>;
  hoje: string;
  dia: string | null;
  aoEscolher: (data: string) => void;
};

/** Calendário do mês: só os dias com evento da aba são botões; o toque filtra a lista pelo dia de início. */
function Calendario({ mes, aoMudarMes, comEvento, hoje, dia, aoEscolher }: CalendarioProps) {
  const { vazios, dias } = gradeDoMes(mes);
  return (
    <div className={s.calendario}>
      <div className={s.calCab}>
        <h2 className={s.calTitulo} aria-live="polite">{rotuloMes(mes)}</h2>
        <div className={s.calNav}>
          <button type="button" className={s.calSeta} onClick={() => aoMudarMes(-1)} aria-label="Mês anterior"><IconArrowLeft size={20} /></button>
          <button type="button" className={s.calSeta} onClick={() => aoMudarMes(1)} aria-label="Próximo mês"><IconArrowRight size={20} /></button>
        </div>
      </div>
      <div className={s.calGrade} role="group" aria-label={`Dias de ${rotuloMes(mes)}`}>
        {SEMANA.map((l, i) => <small key={i} className={s.calSemana} aria-hidden="true">{l}</small>)}
        {Array.from({ length: vazios }, (_, i) => <span key={`v${i}`} aria-hidden="true" />)}
        {dias.map((d) => {
          const tem = comEvento.has(d.data);
          const marcaHoje = d.data === hoje;
          if (!tem) return <span key={d.data} className={cx(s.calDia, marcaHoje && s.calHoje)} aria-current={marcaHoje ? "date" : undefined}>{d.numero}</span>;
          const nome = SEMANA_EXTENSO[new Date(`${d.data}T12:00:00Z`).getUTCDay()];
          return (
            <button
              key={d.data} type="button" onClick={() => aoEscolher(d.data)} aria-pressed={dia === d.data}
              aria-label={`Eventos de ${nome}, ${diaCurto(d.data)}`}
              className={cx(s.calDia, s.calBotao, marcaHoje && s.calHoje, dia === d.data && s.calSelecionado)}
              aria-current={marcaHoje ? "date" : undefined}
            >
              {d.numero}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Cartao({ e, agora }: { e: ResumoEvento; agora: Date }) {
  const sit = situacao(e, agora);
  return (
    <li className={cx(s.cartao, sit === "cancelado" && s.cartaoCancelado)}>
      <TileData inicio={e.inicio} cancelado={sit === "cancelado"} />
      <div className={s.cartaoCorpo}>
        <SeloSituacao evento={e} agora={agora} />
        <h3 className={s.cartaoTitulo}><Link href={`/eventos/${e.id}`}>{e.titulo}</Link></h3>
        <MetaEvento inicio={e.inicio} fim={e.fim} diaInteiro={e.diaInteiro} local={e.local} />
      </div>
      {sit === "cancelado" || sit === "encerrado" ? null : (
        <div className={s.cartaoAcao}>
          <LembrarMe
            eventoId={e.id} titulo={e.titulo} diaInteiro={e.diaInteiro} instanteVespera={e.instanteVespera} instanteNoDia={e.instanteNoDia}
            inicial={e.meuLembrete} pequeno
          />
        </div>
      )}
    </li>
  );
}

type Props = {
  itens: ResumoEvento[];
  /** caminho da capa → URL assinada e curta (gerada no servidor). */
  capas: Record<string, string>;
  agoraIso: string;
  aba: AbaEventos;
  /** Abas Próximos/Passados (links, renderizados no servidor). */
  abas: ReactNode;
  /** Painéis do servidor (Meus lembretes e Como funcionam), abaixo do calendário. */
  rail: ReactNode;
};

/**
 * Lista de Eventos com busca por nome ou local e calendário por dia (ticket 67). Os dados já chegam autorizados pelo banco;
 * aqui só se filtra o que a pessoa já pode ver, sem nova consulta.
 */
export function ListaFiltravel({ itens, capas, agoraIso, aba, abas, rail }: Props) {
  const agora = useMemo(() => new Date(agoraIso), [agoraIso]);
  const hoje = dataSP(agoraIso);
  const comEvento = useMemo(() => diasComEvento(itens), [itens]);
  const [busca, setBusca] = useState("");
  const [dia, setDia] = useState<string | null>(null);
  const [mes, setMes] = useState(() => mesInicial(itens, agoraIso));
  const [calAberto, setCalAberto] = useState(false);
  const resultados = useRef<HTMLDivElement>(null);

  const visiveis = useMemo(() => filtrarEventos(itens, busca, dia), [itens, busca, dia]);
  const filtrando = busca.trim() !== "" || dia !== null;
  const destaque = aba === "proximos" ? visiveis.find((e) => situacao(e, agora) === "andamento") ?? visiveis.find((e) => e.estado === "ativo") : undefined;
  const demais = destaque ? visiveis.filter((e) => e.id !== destaque.id) : visiveis;
  const grupos = agruparPorMes(demais);
  const urlDestaque = destaque?.capaPath ? capas[destaque.capaPath] : undefined;

  function escolherDia(data: string) {
    setDia((atual) => (atual === data ? null : data));
    setCalAberto(false);
    resultados.current?.scrollIntoView({ block: "nearest" });
  }
  function limpar() {
    setBusca("");
    setDia(null);
  }
  const calendario = (
    <Calendario mes={mes} aoMudarMes={(n) => setMes((m) => somarMeses(m, n))} comEvento={comEvento} hoje={hoje} dia={dia} aoEscolher={escolherDia} />
  );

  return (
    <>
      <div className={s.barra}>
        {abas}
        <div className={s.buscaLinha}>
          <label className={s.busca}>
            <span className="sr-only">Buscar evento ou local</span>
            <IconSearch size={20} className={s.buscaIcone} aria-hidden="true" />
            <input
              type="search" value={busca} onChange={(ev) => setBusca(ev.target.value)} placeholder="Buscar evento ou local"
              maxLength={BUSCA_MAX} autoComplete="off" enterKeyHint="search" className={s.buscaCampo}
            />
          </label>
          <button type="button" className={cx(s.botao, s.botaoIcone, s.abrirCal)} onClick={() => setCalAberto(true)} aria-label="Filtrar por dia">
            <IconCalendar size={20} />
          </button>
        </div>
      </div>

      <div className={s.grade}>
        <div className={s.principal} ref={resultados}>
          {dia ? (
            <button type="button" className={cx(s.botao, s.ativo, s.mini, s.chipFiltro)} onClick={() => setDia(null)}>
              {diaCurto(dia)} · Limpar filtro <IconX size={20} style={{ width: 14, height: 14 }} />
            </button>
          ) : null}
          <p className="sr-only" role="status">
            {filtrando ? `${visiveis.length} ${visiveis.length === 1 ? "evento encontrado" : "eventos encontrados"}.` : ""}
          </p>

          {itens.length === 0 ? (
            <EmptyState
              icone={<IconCalendarStar />}
              titulo={aba === "proximos" ? "Nenhum evento por enquanto" : "Nenhum evento passado"}
              texto={aba === "proximos" ? "Quando alguém criar um evento, ele aparece aqui e no feed Geral." : "Eventos encerrados ficam aqui por 30 dias."}
            />
          ) : visiveis.length === 0 ? (
            <EmptyState
              icone={<IconSearch />} titulo="Nenhum evento encontrado" texto="Consulte outro dia ou altere a busca."
              acao={<Button variant="secondary" onClick={limpar}>Limpar busca e filtro</Button>}
            />
          ) : null}

          {destaque ? (
            <section className={s.heroi} aria-label="Evento em destaque">
              {urlDestaque ? (
                <div className={s.poster}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- URL assinada do Storage */}
                  <img className={s.capa} src={urlDestaque} alt="" loading="eager" decoding="async" referrerPolicy="no-referrer" />
                  <span className={cx(s.selo, s.seloSobreCapa, situacao(destaque, agora) === "andamento" && s.seloAndamento)}>
                    {situacao(destaque, agora) === "andamento" ? "Em andamento" : "Próximo evento"}
                  </span>
                </div>
              ) : null}
              <div className={s.heroiLinha}>
                <TileData inicio={destaque.inicio} tamanho="grande" />
                <div className={s.heroiCorpo}>
                  {urlDestaque ? null : (
                    <span className={cx(s.selo, situacao(destaque, agora) === "andamento" && s.seloAndamento)}>
                      {situacao(destaque, agora) === "andamento" ? "Em andamento" : "Próximo evento"}
                    </span>
                  )}
                  <h2 className={s.heroiTitulo}><Link href={`/eventos/${destaque.id}`}>{destaque.titulo}</Link></h2>
                  <MetaEvento inicio={destaque.inicio} fim={destaque.fim} diaInteiro={destaque.diaInteiro} local={destaque.local} />
                </div>
              </div>
              <div className={cx(s.acoes, s.heroiAcoes)}>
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

        <aside className={s.rail} aria-label="Calendário e lembretes">
          <section className={cx(s.painel, s.painelCalendario)} aria-label="Calendário">{calendario}</section>
          {rail}
        </aside>
      </div>

      <Dialog aberto={calAberto} onFechar={() => setCalAberto(false)} titulo="Filtrar por dia" variante="sheet">
        {calAberto ? calendario : null}
      </Dialog>
    </>
  );
}
