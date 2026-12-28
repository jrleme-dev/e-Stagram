// Conversões puras entre a edição (como o banco devolve) e o estado do formulário do editor, mais as pendências
// mostradas na conferência. Nada aqui decide permissão: o banco valida tudo de novo ao salvar e ao publicar.
import { linkValido, textoLimpo, LIMITE_ALTERNATIVAS, type Bloco, type FotoAgenda, type Edicao, type Item, type SecaoItem, type TipoEdicao } from "./tipos.ts";

export type ItemEd = { chave: string; secao: SecaoItem; titulo: string; fonte: string; resumo: string; link: string; destaque: boolean };
export type IndicadorEd = { chave: string; rotulo: string; valor: string };
export type BlocoEd = { chave: string; tipo: "paragrafo" | "titulo" | "lista" | "tabela"; texto: string; nivel: 2 | 3; itensTexto: string; colunas: string[]; linhas: string[][] };
export type QuizEd = { pergunta: string; alternativas: string[]; correta: number; explicacao: string };
export type EstadoEditor = {
  fotos?: FotoAgenda[];
  titulo: string;
  subtitulo: string;
  data: string;
  hojeTexto: string;
  hojeExtras: Bloco[];
  indicadores: IndicadorEd[];
  itens: ItemEd[];
  quiz: QuizEd | null;
  corpo: BlocoEd[];
};

let contador = 0;
export const novaChave = () => `k${++contador}`;

export const itemVazio = (secao: SecaoItem): ItemEd => ({ chave: novaChave(), secao, titulo: "", fonte: "", resumo: "", link: "", destaque: false });
export const blocoVazio = (tipo: BlocoEd["tipo"]): BlocoEd => ({
  chave: novaChave(), tipo, texto: "", nivel: 2, itensTexto: "", colunas: ["Coluna 1", "Coluna 2"], linhas: [["", ""]],
});
export const quizVazio = (): QuizEd => ({ pergunta: "", alternativas: ["", ""], correta: 0, explicacao: "" });

export function estadoDeEdicao(e: Edicao): EstadoEditor {
  const hoje = e.blocos.filter((b) => b.secao === "hoje");
  const paragrafos = hoje.flatMap((b) => (b.tipo === "paragrafo" ? [b.conteudo.texto] : []));
  const indicadores = hoje.flatMap((b) => (b.tipo === "indicadores" ? b.conteudo.itens.map((i) => ({ chave: novaChave(), rotulo: i.rotulo, valor: i.valor })) : []));
  const hojeExtras = hoje.filter((b) => b.tipo === "titulo" || b.tipo === "lista" || b.tipo === "tabela");
  const corpo: BlocoEd[] = e.blocos
    .filter((b) => b.secao === "corpo")
    .flatMap((b): BlocoEd[] => {
      const base = blocoVazio(b.tipo === "indicadores" ? "paragrafo" : b.tipo);
      if (b.tipo === "paragrafo") return [{ ...base, texto: b.conteudo.texto }];
      if (b.tipo === "titulo") return [{ ...base, texto: b.conteudo.texto, nivel: b.conteudo.nivel === 3 ? 3 : 2 }];
      if (b.tipo === "lista") return [{ ...base, itensTexto: b.conteudo.itens.join("\n") }];
      if (b.tipo === "tabela") return [{ ...base, colunas: [...b.conteudo.colunas], linhas: b.conteudo.linhas.map((l) => [...l]) }];
      return [];
    });
  return {
    fotos: e.fotos ?? [],
    titulo: e.titulo,
    subtitulo: e.subtitulo ?? "",
    data: e.data,
    hojeTexto: paragrafos.join("\n\n"),
    hojeExtras,
    indicadores,
    itens: e.itens.map((i) => ({ chave: novaChave(), secao: i.secao, titulo: i.titulo, fonte: i.fonte ?? "", resumo: i.resumo ?? "", link: i.link ?? "", destaque: i.destaque })),
    quiz: e.quiz ? { pergunta: e.quiz.pergunta, alternativas: [...e.quiz.alternativas], correta: e.quiz.correta ?? 0, explicacao: e.quiz.explicacao ?? "" } : null,
    corpo,
  };
}

export const estadoVazio = (data: string, titulo = ""): EstadoEditor => ({
  titulo, subtitulo: "", data, hojeTexto: "", hojeExtras: [], indicadores: [], itens: [], quiz: null, corpo: [],
});

const aparar = (s: string) => s.trim();

/** Blocos do estado do editor, no formato que o banco aceita. Linhas/itens em branco são descartados. */
export function blocosDeEstado(s: EstadoEditor, tipo: TipoEdicao): Bloco[] {
  if (tipo === "diaria") {
    const blocos: Bloco[] = [];
    const indicadores = s.indicadores.map((i) => ({ rotulo: aparar(i.rotulo), valor: aparar(i.valor) })).filter((i) => i.rotulo !== "" || i.valor !== "");
    if (indicadores.length > 0) blocos.push({ secao: "hoje", tipo: "indicadores", conteudo: { itens: indicadores } });
    for (const p of s.hojeTexto.split(/\n\s*\n/).map(aparar).filter((p) => p !== "")) blocos.push({ secao: "hoje", tipo: "paragrafo", conteudo: { texto: p } });
    return [...blocos, ...s.hojeExtras];
  }
  const blocos: Bloco[] = [];
  for (const b of s.corpo) {
    if (b.tipo === "paragrafo") {
      const t = aparar(b.texto);
      if (t) blocos.push({ secao: "corpo", tipo: "paragrafo", conteudo: { texto: t } });
    } else if (b.tipo === "titulo") {
      const t = aparar(b.texto);
      if (t) blocos.push({ secao: "corpo", tipo: "titulo", conteudo: { texto: t, nivel: b.nivel } });
    } else if (b.tipo === "lista") {
      const itens = b.itensTexto.split("\n").map(aparar).filter((i) => i !== "");
      if (itens.length > 0) blocos.push({ secao: "corpo", tipo: "lista", conteudo: { itens } });
    } else {
      const colunas = b.colunas.map(aparar);
      const linhas = b.linhas.map((l) => l.map(aparar)).filter((l) => l.some((c) => c !== ""));
      if (linhas.length > 0) blocos.push({ secao: "corpo", tipo: "tabela", conteudo: { colunas, linhas } });
    }
  }
  return blocos;
}

export function itensDeEstado(s: EstadoEditor): Item[] {
  return s.itens
    .filter((i) => i.titulo.trim() !== "")
    .map((i) => ({
      secao: i.secao, titulo: aparar(i.titulo), fonte: aparar(i.fonte) || null, resumo: aparar(i.resumo) || null,
      link: linkValido(aparar(i.link)), destaque: i.destaque,
    }));
}

// Alternativas em branco saem; o índice do gabarito acompanha (se a correta estava em branco, vira -1 e o banco recusa).
function quizParaDados(q: QuizEd) {
  const mantidas = q.alternativas.map((a, i) => ({ a: aparar(a), i })).filter((x) => x.a !== "");
  return {
    pergunta: aparar(q.pergunta), alternativas: mantidas.map((x) => x.a),
    correta: mantidas.findIndex((x) => x.i === q.correta), explicacao: aparar(q.explicacao) || null,
  };
}

/** Corpo enviado ao banco (agenda_salvar_rascunho). Os links continuam como digitados: quem descarta os inválidos é o banco. */
export function dadosDeEstado(s: EstadoEditor, tipo: TipoEdicao) {
  return {
    titulo: aparar(s.titulo) || undefined,
    subtitulo: aparar(s.subtitulo) || null,
    data: s.data,
    ...(tipo === "diaria" && s.fotos?.length ? { fotos: s.fotos.map(({ id, legenda, incluir }) => ({ id, legenda: legenda.trim(), incluir })) } : {}),
    blocos: blocosDeEstado(s, tipo),
    itens: tipo === "diaria"
      ? s.itens.filter((i) => i.titulo.trim() !== "").map((i) => ({
          secao: i.secao, titulo: aparar(i.titulo), fonte: aparar(i.fonte) || null, resumo: aparar(i.resumo) || null, link: aparar(i.link) || null, destaque: i.destaque,
        }))
      : [],
    quiz: tipo === "diaria" && s.quiz && s.quiz.pergunta.trim() !== ""
      ? quizParaDados(s.quiz)
      : null,
  };
}

/** Dados prontos para duplicar uma edição já publicada em um novo rascunho (corrigir erro de digitação, substituir). */
export function dadosDeEdicao(e: Edicao) {
  return dadosDeEstado(estadoDeEdicao(e), e.tipo);
}

/** Edição montada a partir do formulário, só para a prévia (mesmos componentes da leitura). */
export function edicaoDePrevia(s: EstadoEditor, tipo: TipoEdicao, id: string): Edicao {
  const d = dadosDeEstado(s, tipo);
  const quiz = d.quiz && d.quiz.alternativas.length >= 2
    ? { pergunta: d.quiz.pergunta, alternativas: d.quiz.alternativas, resposta: null, correta: null, explicacao: null }
    : null;
  return {
    id, tipo, data: s.data, titulo: aparar(s.titulo) || (tipo === "diaria" ? "Agenda Diária" : "Sem título"),
    subtitulo: aparar(s.subtitulo) || null, estado: "rascunho", publicadaEm: null,
    fotos: s.fotos?.filter((f) => f.incluir),
    blocos: d.blocos, itens: itensDeEstado(s), quiz,
  };
}

export type Pendencia = { campo: string; texto: string; bloqueia: boolean };

/** Conferência: o que falta ou merece atenção antes de publicar. "bloqueia" impede o botão Publicar. */
export function pendencias(s: EstadoEditor, tipo: TipoEdicao): Pendencia[] {
  const p: Pendencia[] = [];
  if (s.fotos?.some((f) => f.incluir && !f.legenda.trim()))
    p.push({ campo: "fotos", texto: "Adicione uma legenda a cada foto selecionada.", bloqueia: true });
  if (s.fotos?.length && !s.fotos.some((f) => f.incluir))
    p.push({ campo: "fotos", texto: "Sem fotos selecionadas. A publicação descartará as imagens do rascunho.", bloqueia: false });
  if (textoLimpo(s.titulo.trim(), 160, { linha: true }) === null) p.push({ campo: "titulo", texto: "Informe o título (até 160 caracteres, em uma linha).", bloqueia: true });
  const blocos = blocosDeEstado(s, tipo);
  const itens = s.itens.filter((i) => i.titulo.trim() !== "");
  if (tipo === "diaria" && blocos.length + itens.length === 0) p.push({ campo: "conteudo", texto: "A Diária está vazia: adicione o texto de Hoje, notícias ou um quiz.", bloqueia: true });
  if (tipo === "especial" && blocos.length === 0) p.push({ campo: "conteudo", texto: "A Especial precisa de pelo menos um bloco com texto.", bloqueia: true });
  const semLink = itens.filter((i) => i.secao === "clipping" && i.link.trim() === "").length;
  const linkRuim = itens.filter((i) => i.link.trim() !== "" && linkValido(i.link.trim()) === null).length;
  if (linkRuim > 0) p.push({ campo: "links", texto: `${linkRuim} ${linkRuim === 1 ? "link não é" : "links não são"} do Núcleo (https://${"nucleo.grupocriar.com.br"}/…) e será${linkRuim === 1 ? "" : "ão"} publicado${linkRuim === 1 ? "" : "s"} sem link.`, bloqueia: false });
  if (semLink > 0) p.push({ campo: "links", texto: `${semLink} ${semLink === 1 ? "notícia está" : "notícias estão"} sem link do Núcleo.`, bloqueia: false });
  if (s.quiz && s.quiz.pergunta.trim() !== "") {
    const alt = s.quiz.alternativas.map(aparar);
    if (alt.some((a) => a === "")) p.push({ campo: "quiz", texto: "Há alternativa do quiz em branco: ela será descartada.", bloqueia: false });
    const preenchidas = alt.filter((a) => a !== "");
    if (preenchidas.length < 2) p.push({ campo: "quiz", texto: "O quiz precisa de pelo menos duas alternativas.", bloqueia: true });
    else if (s.quiz.correta >= alt.length || alt[s.quiz.correta] === "") p.push({ campo: "quiz", texto: "Marque qual alternativa é a correta (gabarito).", bloqueia: true });
    if (alt.length > LIMITE_ALTERNATIVAS) p.push({ campo: "quiz", texto: "O quiz aceita até 6 alternativas.", bloqueia: true });
  } else if (tipo === "diaria") {
    p.push({ campo: "quiz", texto: "Sem quiz nesta edição.", bloqueia: false });
  }
  return p;
}
