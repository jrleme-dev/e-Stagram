import Link from "next/link";
import { Avatar, EmptyState, ErrorState, IconArrowLeft, IconArrowRight } from "@/components/ui";
import { aniversariantesDoMes } from "./dados";
import { MESES, mesVizinho, textoMesAno, type Aniversariante } from "./tipos";
import s from "./aniversarios.module.css";

/** Hoje (ano, mês) no horário de Brasília, o mesmo fuso do banco (`private.agenda_hoje`). */
export function hojeBrasilia(agora = new Date()): { ano: number; mes: number; dia: number } {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(agora).split("-");
  return { ano: Number(p[0]), mes: Number(p[1]), dia: Number(p[2]) };
}

function agrupar(lista: Aniversariante[]): Array<[number, Aniversariante[]]> {
  const m = new Map<number, Aniversariante[]>();
  for (const a of lista) m.set(a.dia, [...(m.get(a.dia) ?? []), a]);
  return [...m.entries()].sort((x, y) => x[0] - y[0]);
}

/** Aniversariantes do mês, agrupados por dia, com setas para o mês anterior e o seguinte. O banco só devolve quem a pessoa pode ver. */
export async function ListaAniversariantes({ ano, mes }: { ano: number; mes: number }) {
  const lista = await aniversariantesDoMes(ano, mes);
  const anterior = mesVizinho({ ano, mes }, -1);
  const proximo = mesVizinho({ ano, mes }, 1);
  const hoje = hojeBrasilia();
  const ehMesAtual = hoje.ano === ano && hoje.mes === mes;

  return (
    <section className={s.pagina} aria-labelledby="aniv-titulo">
      <div className={s.cabecalho}>
        <h1 id="aniv-titulo" className={s.mes}>{MESES[mes - 1]} de {ano}</h1>
        <nav className={s.setas} aria-label="Trocar de mês">
          {anterior ? <Link href={`/aniversarios?mes=${textoMesAno(anterior.ano, anterior.mes)}`} aria-label={`${MESES[anterior.mes - 1]} de ${anterior.ano}`} className={s.seta}><IconArrowLeft size={24} /></Link> : null}
          {!ehMesAtual ? <Link href="/aniversarios" className={s.seta}>Este mês</Link> : null}
          {proximo ? <Link href={`/aniversarios?mes=${textoMesAno(proximo.ano, proximo.mes)}`} aria-label={`${MESES[proximo.mes - 1]} de ${proximo.ano}`} className={s.seta}><IconArrowRight size={24} /></Link> : null}
        </nav>
      </div>
      {lista === null ? (
        <ErrorState titulo="Não foi possível carregar os aniversariantes" texto="Atualize a página em instantes." />
      ) : lista.length === 0 ? (
        <EmptyState titulo="Ninguém faz aniversário neste mês" texto="Aparecem aqui você e quem se segue mutuamente com você e informou a data." />
      ) : (
        agrupar(lista).map(([dia, pessoas]) => (
          <div key={dia} className={`${s.dia} ${pessoas.some((p) => p.hoje) ? s.diaHoje : ""}`}>
            <h2 className={s.diaTitulo}>Dia {dia}{pessoas.some((p) => p.hoje) ? " · hoje" : ""}</h2>
            <ul className={s.lista}>
              {pessoas.map((p) => (
                <li key={p.perfilId} className={`${s.pessoa} ${p.hoje ? s.pessoaHoje : ""}`}>
                  <Avatar nome={p.nome} size={40} usuario={p.usuario} perfilId={p.perfilId} />
                  <span className={s.pessoaNome}>
                    <Link href={`/u/${p.usuario}`}><strong>{p.nome}</strong></Link>{p.eu ? " (você)" : ""}
                    <small>@{p.usuario}</small>
                  </span>
                  {p.hoje && p.postId ? <Link href={`/post/${p.postId}`} className={s.selo}>Ver cartão</Link> : null}
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
    </section>
  );
}
