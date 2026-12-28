import Link from "next/link";
import { IconCalendar, IconCheck, IconInfo, IconShield } from "@/components/ui";
import { diaDaSemana, diaDoMes, mesAbreviado, type ResumoEdicao, type TipoEdicao } from "./tipos";
import s from "./agenda.module.css";

type Filtro = "todas" | TipoEdicao;

/** Histórico das edições dentro da guarda de 30 dias. Os filtros são links (sem estado no cliente). */
export function Historico({ lista, atualId, filtro, base, previa = false }: { lista: ResumoEdicao[]; atualId: string | null; filtro: Filtro; base: string; previa?: boolean }) {
  const visiveis = filtro === "todas" ? lista : lista.filter((e) => e.tipo === filtro);
  const hrefFiltro = (f: Filtro) => (f === "todas" ? base : `${base}?tipo=${f}`);
  return (
    <section className={s.painel} id="historico" aria-labelledby="historico-titulo">
      <h2 id="historico-titulo">Edições</h2>
      <nav className={s.filtros} aria-label="Filtrar edições">
        {(["todas", "diaria", "especial"] as const).map((f) => (
          <Link key={f} href={hrefFiltro(f)} className={s.chip} aria-current={filtro === f ? "true" : undefined} scroll={false}>
            {f === "todas" ? "Todas" : f === "diaria" ? "Diárias" : "Especiais"}
          </Link>
        ))}
      </nav>
      {visiveis.length === 0 ? (
        <p className={s.texto}>Nenhuma edição {filtro === "todas" ? "nos últimos 30 dias" : "deste tipo"}.</p>
      ) : (
        <ul className={s.edicoes}>
          {visiveis.map((e) => (
            <li key={e.id}>
              <Link href={previa ? `${base}?edicao=${e.id}&tipo=${filtro}` : `/agenda/${e.id}${filtro === "todas" ? "" : `?tipo=${filtro}`}`} className={s.edicao} aria-current={e.id === atualId ? "page" : undefined}>
                <span className={s.dia} aria-hidden="true"><strong>{diaDoMes(e.data)}</strong><small>{mesAbreviado(e.data)}</small></span>
                <span className={s.edicaoInfo}>
                  <strong>{e.titulo}</strong>
                  <span className="sr-only">{diaDoMes(e.data)} de {mesAbreviado(e.data)}</span>
                  <small>
                    <span>{diaDaSemana(e.data)}</span>
                    {e.tipo === "especial" ? <span className={`${s.selo} ${s.seloEspecial}`}>Especial</span> : null}
                    {e.respondida ? <span className={`${s.selo} ${s.seloOk}`}><IconCheck size={20} /> Quiz respondido</span> : null}
                  </small>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className={s.legenda}>Só ficam as edições dos últimos 30 dias; depois elas são apagadas.</p>
    </section>
  );
}

export function RegrasAgenda() {
  return (
    <section className={s.painel} aria-label="Sobre a Agenda">
      <h2>Sobre a Agenda</h2>
      <ul className={s.fatos}>
        <li><IconCalendar size={20} /><span>Comunicado interno do Núcleo, adaptado para leitura no e-Stagram.</span></li>
        <li><IconInfo size={20} /><span>O quiz aceita uma resposta por pessoa; a correção aparece depois de responder.</span></li>
        <li><IconShield size={20} /><span>As edições não têm curtidas, comentários nem ranking.</span></li>
      </ul>
    </section>
  );
}

export function PlacarPessoal({ respondidas, acertos, titulo = "Seu quiz" }: { respondidas: number; acertos: number; titulo?: string }) {
  return (
    <section className={s.painel} aria-label={titulo}>
      <h2>{titulo}</h2>
      <dl className={s.placar}>
        <div><dt>Respondidas</dt><dd>{respondidas}</dd></div>
        <div><dt>Acertos</dt><dd>{acertos}</dd></div>
      </dl>
    </section>
  );
}
