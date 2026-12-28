import type { ReactNode } from "react";
import { IconCalendar, IconExternal, IconHelp, IconLeaf, IconNews, IconStar } from "@/components/ui";
import { BarraSecoes } from "./BarraSecoes";
import { Galeria } from "./Galeria";
import { QuizCartao } from "./QuizCartao";
import { dataLonga, diaDaSemana, linkValido, ROTULO_SECAO, type Bloco, type Edicao, type Item } from "./tipos";
import s from "./agenda.module.css";

// Leitura da edição: só componentes React sobre texto simples (o React escapa tudo; nenhum HTML vindo do conteúdo).
// Usada na página e na prévia do editor, para a conferência mostrar exatamente o que o membro verá.

export function Cabecalho({ edicao, acoes }: { edicao: Pick<Edicao, "tipo" | "data" | "titulo" | "subtitulo">; acoes?: ReactNode }) {
  const especial = edicao.tipo === "especial";
  return (
    <header className={s.heroi}>
      <svg className={s.ondas} viewBox="0 0 520 180" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        {Array.from({ length: 19 }, (_, i) => (
          <path key={i} d={`M 0 ${182 + i * 3} C 180 ${180 - i * 5}, 360 ${20 + i * 9}, 524 ${30 + i * 4}`} />
        ))}
      </svg>
      <span className={s.heroiIcone}>{especial ? <IconStar size={24} /> : <IconCalendar size={24} />}</span>
      <div className={s.heroiCorpo}>
        {especial ? <span className={`${s.selo} ${s.seloEspecial}`}><IconStar size={20} /> Edição Especial</span> : <span className={s.selo}>Comunicado do dia</span>}
        <h1 className={s.heroiTitulo}>{edicao.titulo}</h1>
        {edicao.subtitulo ? <p className={s.heroiTexto}>{edicao.subtitulo}</p> : null}
        <div className={s.heroiMeta}>
          <span><IconCalendar size={20} /> <time dateTime={edicao.data}>{diaDaSemana(edicao.data)}, {dataLonga(edicao.data)}</time></span>
          <span>Origem: Núcleo · Grupo Criar</span>
        </div>
      </div>
      {acoes ? <div className={s.heroiAcoes}>{acoes}</div> : null}
    </header>
  );
}

function CabecalhoSecao({ icone, titulo, sub, id }: { icone: ReactNode; titulo: string; sub?: string; id: string }) {
  return (
    <div className={s.secaoCab}>
      <span className={s.secaoIcone}>{icone}</span>
      <div>
        <h2 className={s.secaoTitulo} id={`${id}-titulo`}>{titulo}</h2>
        {sub ? <p className={s.secaoSub}>{sub}</p> : null}
      </div>
    </div>
  );
}

function BlocosHoje({ blocos }: { blocos: Bloco[] }) {
  return (
    <>
      {blocos.map((b, i) => {
        if (b.tipo === "indicadores") {
          return (
            <ul key={i} className={s.metricas} aria-label="Indicadores do dia">
              {b.conteudo.itens.map((m, j) => <li key={j} className={s.metrica}><strong>{m.valor}</strong><span>{m.rotulo}</span></li>)}
            </ul>
          );
        }
        if (b.tipo === "paragrafo") return <div key={i} className={s.notas}><p>{b.conteudo.texto}</p></div>;
        return <div key={i} className={s.notas}><Corpo blocos={[b]} /></div>;
      })}
    </>
  );
}

function Noticia({ item }: { item: Item }) {
  // Defesa em profundidade: o banco já só guarda links do Núcleo, e aqui conferimos de novo antes de montar o <a>.
  const link = linkValido(item.link);
  return (
    <li className={`${s.noticia} ${item.destaque ? s.noticiaDestaque : ""}`}>
      <div className={s.noticiaTopo}>
        {item.destaque ? <span className={s.selo}><IconStar size={20} /> Destaque</span> : null}
        {item.fonte ? <span className={s.fonte}>{item.fonte}</span> : null}
      </div>
      <h3>{item.titulo}</h3>
      {item.resumo ? <p>{item.resumo}</p> : null}
      {link ? (
        <a className={s.ler} href={link} target="_blank" rel="noopener noreferrer">
          Ler no Núcleo <IconExternal size={20} /><span className="sr-only"> (abre em nova aba; exige o login do Núcleo)</span>
        </a>
      ) : null}
    </li>
  );
}

function SecaoNoticias({ id, icone, titulo, itens }: { id: string; icone: ReactNode; titulo: string; itens: Item[] }) {
  return (
    <section className={s.cartao} id={id} aria-labelledby={`${id}-titulo`}>
      <CabecalhoSecao id={id} icone={icone} titulo={titulo} sub={`${itens.length} ${itens.length === 1 ? "item" : "itens"}`} />
      <ul className={s.noticias}>{itens.map((i, k) => <Noticia key={k} item={i} />)}</ul>
    </section>
  );
}

/** Leitura linear da Especial (e dos blocos de texto de qualquer edição). */
export function Corpo({ blocos }: { blocos: Bloco[] }) {
  return (
    <>
      {blocos.map((b, i) => {
        switch (b.tipo) {
          case "titulo": return b.conteudo.nivel === 3 ? <h3 key={i}>{b.conteudo.texto}</h3> : <h2 key={i}>{b.conteudo.texto}</h2>;
          case "paragrafo": return <p key={i}>{b.conteudo.texto}</p>;
          case "lista": return <ul key={i}>{b.conteudo.itens.map((t, j) => <li key={j}>{t}</li>)}</ul>;
          case "tabela":
            return (
              <div key={i} className={s.tabelaBloco}>
                <table className={s.tabela} role="table">
                  <thead role="rowgroup">
                    <tr role="row">{b.conteudo.colunas.map((c, j) => <th key={j} scope="col" role="columnheader">{c}</th>)}</tr>
                  </thead>
                  <tbody role="rowgroup">
                    {b.conteudo.linhas.map((l, j) => (
                      <tr key={j} role="row">{l.map((c, k) => <td key={k} role="cell" data-rotulo={b.conteudo.colunas[k]}>{c}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          default: return null;
        }
      })}
    </>
  );
}

/** Miolo da edição: Diária (seções + quiz) ou Especial (texto corrido). `previa` desliga o envio do quiz. */
export function EdicaoLeitura({ edicao, previa = false }: { edicao: Edicao; previa?: boolean }) {
  if (edicao.tipo === "especial") {
    return (
      <article className={s.cartao} aria-label={edicao.titulo}>
        <div className={s.artigo}><Corpo blocos={edicao.blocos} /></div>
      </article>
    );
  }
  const hoje = edicao.blocos.filter((b) => b.secao === "hoje");
  const temHoje = hoje.length > 0 || !!edicao.fotos?.some((f) => f.incluir);
  const clipping = edicao.itens.filter((i) => i.secao === "clipping");
  const saude = edicao.itens.filter((i) => i.secao === "saude");
  const outros = edicao.itens.filter((i) => i.secao === "outros");
  type Secao = { id: string; rotulo: string; icone: ReactNode };
  const secoes: Secao[] = ([
    temHoje ? { id: "secao-hoje", rotulo: ROTULO_SECAO.hoje, icone: <IconCalendar size={20} /> } : null,
    clipping.length > 0 ? { id: "secao-clipping", rotulo: "Clipping", icone: <IconNews size={20} /> } : null,
    saude.length > 0 ? { id: "secao-saude", rotulo: "Saúde e bem-estar", icone: <IconLeaf size={20} /> } : null,
    outros.length > 0 ? { id: "secao-outros", rotulo: "Outros", icone: <IconNews size={20} /> } : null,
    edicao.quiz ? { id: "secao-quiz", rotulo: "Quiz", icone: <IconHelp size={20} /> } : null,
  ] as Array<Secao | null>).filter((x): x is Secao => x !== null);

  if (secoes.length === 0) {
    return <section className={s.cartao}><p className={s.texto}>Esta edição não tem conteúdo.</p></section>;
  }
  return (
    <>
      {secoes.length > 1 ? <BarraSecoes secoes={secoes.map((x) => ({ id: x.id, rotulo: x.rotulo }))} icones={secoes.map((x) => <span key={x.id} aria-hidden="true" className={s.iconeBarra}>{x.icone}</span>)} /> : null}
      {temHoje ? (
        <section className={s.cartao} id="secao-hoje" aria-labelledby="secao-hoje-titulo">
          <CabecalhoSecao id="secao-hoje" icone={<IconCalendar size={20} />} titulo={ROTULO_SECAO.hoje} sub="Números e avisos do dia" />
          <BlocosHoje blocos={hoje} />
          <Galeria edicao={edicao.id} fotos={edicao.fotos ?? []} />
        </section>
      ) : null}
      {clipping.length > 0 ? <SecaoNoticias id="secao-clipping" icone={<IconNews size={20} />} titulo={ROTULO_SECAO.clipping} itens={clipping} /> : null}
      {saude.length > 0 ? <SecaoNoticias id="secao-saude" icone={<IconLeaf size={20} />} titulo={ROTULO_SECAO.saude} itens={saude} /> : null}
      {outros.length > 0 ? <SecaoNoticias id="secao-outros" icone={<IconNews size={20} />} titulo={ROTULO_SECAO.outros} itens={outros} /> : null}
      {edicao.quiz ? (
        <section className={`${s.cartao} ${s.quiz}`} id="secao-quiz" aria-labelledby="secao-quiz-titulo">
          <CabecalhoSecao id="secao-quiz" icone={<IconHelp size={20} />} titulo={ROTULO_SECAO.quiz} sub="Uma resposta por pessoa" />
          <QuizCartao key={edicao.id} edicaoId={edicao.id} quiz={edicao.quiz} previa={previa} />
        </section>
      ) : null}
    </>
  );
}
