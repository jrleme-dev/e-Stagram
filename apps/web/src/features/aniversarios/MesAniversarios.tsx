"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Avatar, Button, Dialog, EmptyState, IconArrowLeft, IconArrowRight, IconBolo, IconCalendar, IconLock, IconPencil, IconX } from "@/components/ui";
import { cx } from "@/components/ui/cx";
import { BaloesFesta, ConfeteFesta, ParedeFesta, Rostos } from "./ArteFesta";
import { CampoAniversario } from "./CampoAniversario";
import { gradeDoMes, mesCurto, MESES, rotuloData, rotuloHoje, SEMANA, tituloMes, type Aniversariante, type DataAniversario } from "./tipos";
import s from "./aniversarios.module.css";

type Props = {
  ano: number;
  mes: number;
  /** Hoje em Brasília (o mesmo fuso do banco). */
  hoje: { ano: number; mes: number; dia: number };
  /** Já autorizada pelo banco: a própria pessoa e seguidores mútuos. Nada além disso chega aqui. */
  lista: Aniversariante[];
  /** Data da própria pessoa (para o campo em "Meu aniversário"). */
  minhaData: DataAniversario | null;
  hrefAnterior: string | null;
  hrefProximo: string | null;
  /** Só preenchido quando o mês mostrado não é o atual. */
  hrefMesAtual: string | null;
};

/** Calendário do mês: só os dias com aniversário são botões; tocar filtra a lista (no cliente, sobre dados já autorizados). */
function Calendario({ p, dias, foco, aoEscolher, titulo = "h2" }: { p: Props; dias: Set<number>; foco: number | null; aoEscolher: (d: number) => void; titulo?: "h2" | "h3" }) {
  const { vazios, dias: total } = gradeDoMes(p.ano, p.mes);
  const ehAtual = p.hoje.ano === p.ano && p.hoje.mes === p.mes;
  const Titulo = titulo;
  return (
    <div className={s.cal}>
      <div className={s.calCab}>
        <Titulo aria-live="polite">{tituloMes(p.ano, p.mes)}</Titulo>
        <div className={s.calNav}>
          {p.hrefAnterior ? <Link href={p.hrefAnterior} className={s.seta} aria-label="Mês anterior"><IconArrowLeft size={20} /></Link> : <span className={s.seta} aria-hidden="true" />}
          {p.hrefProximo ? <Link href={p.hrefProximo} className={s.seta} aria-label="Próximo mês"><IconArrowRight size={20} /></Link> : <span className={s.seta} aria-hidden="true" />}
        </div>
      </div>
      <div className={s.grelha} role="group" aria-label={`Dias de ${tituloMes(p.ano, p.mes)}`}>
        {SEMANA.map((l, i) => <small key={i} aria-hidden="true">{l}</small>)}
        {Array.from({ length: vazios }, (_, i) => <i key={`v${i}`} aria-hidden="true" />)}
        {Array.from({ length: total }, (_, i) => {
          const d = i + 1;
          const ehHoje = ehAtual && d === p.hoje.dia;
          if (!dias.has(d)) return <span key={d} aria-current={ehHoje ? "date" : undefined}>{d}</span>;
          return (
            <button
              key={d} type="button" onClick={() => aoEscolher(d)} aria-pressed={foco === d}
              aria-label={`Aniversários de ${rotuloData({ mes: p.mes, dia: d })}`} aria-current={ehHoje ? "date" : undefined}
              className={cx(s.diaBtn, ehHoje && s.diaHoje2, foco === d && s.diaEscolhido)}
            >
              {d}
            </button>
          );
        })}
      </div>
      <div className={s.legenda}>
        <span><i className={s.ponto} />Aniversário</span>
        {ehAtual ? <span><i className={cx(s.ponto, s.pontoHoje)} />Hoje</span> : p.hrefMesAtual ? <Link href={p.hrefMesAtual} className={s.mesAtual}>Mês atual</Link> : null}
      </div>
    </div>
  );
}

/** Resumo estático das pessoas visíveis que fazem aniversário hoje (nunca consome a marca de "visto" do cartão). */
function ResumoDeHoje({ pessoas, hoje }: { pessoas: Aniversariante[]; hoje: Props["hoje"] }) {
  const cartoes = [...new Set(pessoas.map((x) => x.postId).filter((x): x is string => Boolean(x)))];
  const rostos = pessoas.map((x) => ({ id: x.perfilId, usuario: x.usuario, nome: x.nome }));
  const um = pessoas.length === 1;
  return (
    <section className={cx(s.caixa, s.resumo)} aria-label="Aniversariantes de hoje">
      <ParedeFesta />
      <ConfeteFesta />
      <p className={s.selo}><IconBolo size={20} /> Hoje, {rotuloHoje(hoje.mes, hoje.dia)}</p>
      <Rostos pessoas={rostos} variante="resumo" />
      <h2 className={s.titulo}>{um ? `Hoje é aniversário de ${pessoas[0]!.nome}` : `${pessoas.length} aniversariantes hoje`}</h2>
      {!um ? <p className={s.nomesTexto}>{pessoas.map((x) => x.nome).join(" · ")}</p> : null}
      {cartoes.length === 1 ? (
        <div className={s.botao}><Link href={`/post/${cartoes[0]}`} className={s.verCartaoBotao}>Ver cartão</Link></div>
      ) : cartoes.length > 1 ? (
        <div className={s.botao}><Link href="/" className={s.verCartaoBotao}>Ver cartões de hoje</Link></div>
      ) : null}
      <BaloesFesta />
    </section>
  );
}

export function MesAniversarios(p: Props) {
  const router = useRouter();
  const [foco, setFoco] = useState<number | null>(null);
  const [calAberto, setCalAberto] = useState(false);
  const [meuAberto, setMeuAberto] = useState(false);
  const ehAtual = p.hoje.ano === p.ano && p.hoje.mes === p.mes;
  const dias = new Set(p.lista.map((x) => x.dia));
  const pessoasHoje = ehAtual ? p.lista.filter((x) => x.dia === p.hoje.dia) : [];
  const visiveis = foco ? p.lista.filter((x) => x.dia === foco) : p.lista;
  const mostrarResumo = pessoasHoje.length > 0 && (foco === null || foco === p.hoje.dia);
  const escolher = (d: number) => { setFoco((atual) => (atual === d ? null : d)); setCalAberto(false); };

  return (
    <div className={s.pagina}>
      <div className={s.intro}>
        <div>
          <h1>Aniversariantes do mês</h1>
          <p>Veja quem comemora com você em {MESES[p.mes - 1]}.</p>
        </div>
        <Button variant="secondary" onClick={() => setMeuAberto(true)}><IconBolo size={20} /> Meu aniversário</Button>
      </div>

      <div className={s.grade}>
        <div className={s.principal}>
          {mostrarResumo ? <ResumoDeHoje pessoas={pessoasHoje} hoje={p.hoje} /> : null}
          <div className={s.cabLista}>
            <h2>{foco ? rotuloData({ mes: p.mes, dia: foco }) : tituloMes(p.ano, p.mes)}</h2>
            <div className={s.cabAcoes}>
              {foco ? <Button variant="ghost" onClick={() => setFoco(null)}><IconX size={20} /> Limpar</Button> : null}
              <Button variant="ghost" className={s.soPequeno} onClick={() => setCalAberto(true)} aria-label="Escolher dia e mês"><IconCalendar size={20} /></Button>
            </div>
          </div>
          {visiveis.length === 0 ? (
            <div className={cx(s.caixa, s.caixaPad, s.vazio)}>
              <EmptyState titulo="Nenhum aniversário neste mês" texto="A lista inclui você e as pessoas que seguem você de volta e informaram a data." />
              <div><Button variant="secondary" onClick={() => setMeuAberto(true)}><IconBolo size={20} /> Meu aniversário</Button></div>
            </div>
          ) : (
            <ul className={cx(s.caixa, s.lista)}>
              {visiveis.map((x, i) => {
                const ehDia = ehAtual && x.dia === p.hoje.dia;
                const repetido = visiveis[i - 1]?.dia === x.dia;
                return (
                  <li key={x.perfilId} className={cx(s.linha2, ehDia && s.linhaHoje)}>
                    <div className={cx(s.data, ehDia && s.dataHoje, repetido && s.dataOculta)} aria-hidden={repetido ? "true" : undefined}>
                      {String(x.dia).padStart(2, "0")}
                      <small>{ehDia ? "hoje" : mesCurto(p.mes)}</small>
                    </div>
                    <Link href={`/u/${x.usuario}`} className={s.pessoa}>
                      <Avatar nome={x.nome} size={46} usuario={x.usuario} />
                      <span className={s.pessoaNome}>
                        <strong>{x.nome}{x.eu ? " (você)" : ""}</strong>
                        <small>@{x.usuario}</small>
                      </span>
                    </Link>
                    {ehDia && x.postId ? (
                      <Link href={`/post/${x.postId}`} className={s.verCartao}>Ver cartão</Link>
                    ) : (
                      <Link href={`/u/${x.usuario}`} className={s.irPerfil} aria-label={`Perfil de ${x.nome}`}><IconArrowRight size={20} /></Link>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <aside className={s.lateral}>
          <div className={cx(s.caixa, s.caixaPad, s.soDesktop)}><Calendario p={p} dias={dias} foco={foco} aoEscolher={escolher} /></div>
          <section className={cx(s.caixa, s.caixaPad)} aria-labelledby="aniv-priv">
            <h2 id="aniv-priv"><IconLock size={20} /> Sua privacidade</h2>
            <p className={s.dica}>Só você e seus seguidores mútuos veem a data.</p>
            <Button variant="secondary" onClick={() => setMeuAberto(true)}><IconPencil size={20} /> {p.minhaData ? "Editar minha data" : "Adicionar minha data"}</Button>
          </section>
        </aside>
      </div>

      <Dialog aberto={calAberto} onFechar={() => setCalAberto(false)} titulo="Escolher dia e mês" variante="sheet">
        <Calendario p={p} dias={dias} foco={foco} aoEscolher={escolher} titulo="h3" />
      </Dialog>
      <Dialog aberto={meuAberto} onFechar={() => setMeuAberto(false)} titulo="Meu aniversário">
        <CampoAniversario inicial={p.minhaData} aoMudar={() => router.refresh()} />
      </Dialog>
    </div>
  );
}
