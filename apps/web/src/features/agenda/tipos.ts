// Tipos e validação da Agenda Diária (ticket 49). Tudo que vem do banco passa por parseEdicao antes de chegar à tela:
// só texto simples (o React escapa ao renderizar), formas conhecidas e links do Núcleo. Nada de HTML.

export const HOST_NUCLEO = "nucleo.grupocriar.com.br";
export const TIPOS_EDICAO = ["diaria", "especial"] as const;
export type TipoEdicao = (typeof TIPOS_EDICAO)[number];
export type SecaoItem = "clipping" | "saude" | "outros";

export const LIMITE_ITENS = 120;
export const LIMITE_BLOCOS = 60;
export const LIMITE_ALTERNATIVAS = 6;

export type Indicador = { rotulo: string; valor: string };
export type Bloco =
  | { secao: "hoje" | "corpo"; tipo: "paragrafo"; conteudo: { texto: string } }
  | { secao: "hoje" | "corpo"; tipo: "titulo"; conteudo: { texto: string; nivel?: 2 | 3 } }
  | { secao: "hoje" | "corpo"; tipo: "lista"; conteudo: { itens: string[] } }
  | { secao: "hoje" | "corpo"; tipo: "tabela"; conteudo: { colunas: string[]; linhas: string[][] } }
  | { secao: "hoje" | "corpo"; tipo: "indicadores"; conteudo: { itens: Indicador[] } };

export type Item = { secao: SecaoItem; titulo: string; fonte: string | null; resumo: string | null; link: string | null; destaque: boolean };

export type RespostaQuiz = { escolhida: number; acertou: boolean; correta: number; explicacao: string | null };
export type Quiz = {
  pergunta: string;
  alternativas: string[];
  /** Só existe depois que a pessoa respondeu. */
  resposta: RespostaQuiz | null;
  /** Só vem para editor/admin (rascunho em conferência). */
  correta: number | null;
  explicacao: string | null;
};

export type FotoAgenda = { id: string; legenda: string; incluir: boolean; vertical: boolean };

export type Edicao = {
  fotos?: FotoAgenda[];
  id: string;
  tipo: TipoEdicao;
  data: string; // AAAA-MM-DD
  titulo: string;
  subtitulo: string | null;
  estado: "rascunho" | "publicada";
  publicadaEm: string | null;
  blocos: Bloco[];
  itens: Item[];
  quiz: Quiz | null;
};

export type ResumoEdicao = { id: string; tipo: TipoEdicao; data: string; titulo: string; subtitulo: string | null; temQuiz: boolean; respondida: boolean };
export type EdicaoDeHoje = { id: string; tipo: TipoEdicao; data: string; titulo: string; subtitulo: string | null; secoes: string[] };
export type LinhaEditor = { id: string; tipo: TipoEdicao; data: string; titulo: string; estado: "rascunho" | "publicada"; atualizadaEm: string; criadaPor: string | null };

// ---------------------------------------------------------------------------
// Link do Núcleo: https, host exato, sem porta nem credenciais. Qualquer outro vira "sem link" (espelha o banco).
// ---------------------------------------------------------------------------
const CARACTERES_LINK = /^https:\/\/nucleo\.grupocriar\.com\.br\/[A-Za-z0-9._~:/?#@!$&'()*+,;=%[\]-]*$/;

export function linkValido(valor: unknown): string | null {
  if (typeof valor !== "string" || valor.length === 0 || valor.length > 500) return null;
  if (!CARACTERES_LINK.test(valor)) return null;
  try {
    const u = new URL(valor);
    if (u.protocol !== "https:" || u.hostname !== HOST_NUCLEO || u.port !== "" || u.username !== "" || u.password !== "") return null;
    return valor;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Texto: sem controle (exceto tabulação e quebra de linha) e sem marcas de inversão de leitura.
// ---------------------------------------------------------------------------
const CONTROLE = /[\u0000-\u0008\u000B-\u001F\u007F]/;
const INVERSAO = /[\u202A-\u202E\u2066-\u2069]/;

export function textoLimpo(v: unknown, max: number, opcoes: { linha?: boolean; vazio?: boolean } = {}): string | null {
  if (typeof v !== "string") return null;
  if (v.length > max * 2 || Array.from(v).length > max) return null;
  if (v.length === 0 && !opcoes.vazio) return null;
  if (CONTROLE.test(v) || INVERSAO.test(v)) return null;
  if (opcoes.linha && /[\n\t]/.test(v)) return null;
  return v;
}

const ehObjeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const ehUuidTexto = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const ehData = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(new Date(`${v}T12:00:00Z`).getTime());

function parseBloco(b: unknown): Bloco | null {
  if (!ehObjeto(b) || !ehObjeto(b.conteudo)) return null;
  const secao = b.secao === "hoje" || b.secao === "corpo" ? b.secao : null;
  if (!secao) return null;
  const c = b.conteudo;
  switch (b.tipo) {
    case "paragrafo": {
      const texto = textoLimpo(c.texto, 4000);
      return texto === null ? null : { secao, tipo: "paragrafo", conteudo: { texto } };
    }
    case "titulo": {
      const texto = textoLimpo(c.texto, 160, { linha: true });
      if (texto === null) return null;
      return { secao, tipo: "titulo", conteudo: c.nivel === 3 ? { texto, nivel: 3 } : { texto, nivel: 2 } };
    }
    case "lista": {
      if (!Array.isArray(c.itens) || c.itens.length === 0 || c.itens.length > 30) return null;
      const itens = c.itens.map((i) => textoLimpo(i, 600));
      return itens.every((i): i is string => i !== null) ? { secao, tipo: "lista", conteudo: { itens } } : null;
    }
    case "tabela": {
      if (!Array.isArray(c.colunas) || c.colunas.length < 2 || c.colunas.length > 4 || !Array.isArray(c.linhas) || c.linhas.length === 0 || c.linhas.length > 40) return null;
      const colunas = c.colunas.map((x) => textoLimpo(x, 80, { linha: true }));
      if (!colunas.every((x): x is string => x !== null)) return null;
      const linhas: string[][] = [];
      for (const l of c.linhas) {
        if (!Array.isArray(l) || l.length !== colunas.length) return null;
        const celulas = l.map((x) => textoLimpo(x, 800, { vazio: true }));
        if (!celulas.every((x): x is string => x !== null)) return null;
        linhas.push(celulas);
      }
      return { secao, tipo: "tabela", conteudo: { colunas, linhas } };
    }
    case "indicadores": {
      if (!Array.isArray(c.itens) || c.itens.length === 0 || c.itens.length > 8) return null;
      const itens: Indicador[] = [];
      for (const i of c.itens) {
        if (!ehObjeto(i)) return null;
        const rotulo = textoLimpo(i.rotulo, 80, { linha: true });
        const valor = textoLimpo(i.valor, 40, { linha: true });
        if (rotulo === null || valor === null) return null;
        itens.push({ rotulo, valor });
      }
      return { secao, tipo: "indicadores", conteudo: { itens } };
    }
    default:
      return null;
  }
}

function parseItem(i: unknown): Item | null {
  if (!ehObjeto(i)) return null;
  const secao = i.secao === "clipping" || i.secao === "saude" || i.secao === "outros" ? i.secao : null;
  const titulo = textoLimpo(i.titulo, 300, { linha: true });
  if (!secao || titulo === null) return null;
  const opcional = (v: unknown, max: number, linha: boolean) => (v === null || v === undefined ? null : textoLimpo(v, max, { linha }));
  return {
    secao, titulo,
    fonte: opcional(i.fonte, 120, true),
    resumo: opcional(i.resumo, 1500, false),
    link: linkValido(i.link),
    destaque: i.destaque === true,
  };
}

function parseQuiz(q: unknown): Quiz | null {
  if (!ehObjeto(q)) return null;
  const pergunta = textoLimpo(q.pergunta, 500);
  if (pergunta === null || !Array.isArray(q.alternativas) || q.alternativas.length < 2 || q.alternativas.length > LIMITE_ALTERNATIVAS) return null;
  const alternativas = q.alternativas.map((a) => textoLimpo(a, 300, { linha: true }));
  if (!alternativas.every((a): a is string => a !== null)) return null;
  const n = alternativas.length;
  const indice = (v: unknown): number | null => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v < n ? v : null);
  let resposta: RespostaQuiz | null = null;
  if (ehObjeto(q.resposta)) {
    const escolhida = indice(q.resposta.escolhida);
    const correta = indice(q.resposta.correta);
    if (escolhida !== null && correta !== null && typeof q.resposta.acertou === "boolean") {
      resposta = { escolhida, acertou: q.resposta.acertou, correta, explicacao: q.resposta.explicacao == null ? null : textoLimpo(q.resposta.explicacao, 600) };
    }
  }
  return {
    pergunta, alternativas, resposta,
    correta: indice(q.correta),
    explicacao: q.explicacao == null ? null : textoLimpo(q.explicacao, 600),
  };
}

export function parseEdicao(x: unknown): Edicao | null {
  if (!ehObjeto(x) || !ehUuidTexto(x.id) || !ehData(x.data)) return null;
  const tipo = x.tipo === "diaria" || x.tipo === "especial" ? x.tipo : null;
  const titulo = textoLimpo(x.titulo, 160, { linha: true });
  if (!tipo || titulo === null) return null;
  const blocosBrutos = Array.isArray(x.blocos) ? x.blocos : [];
  const itensBrutos = Array.isArray(x.itens) ? x.itens : [];
  return {
    id: x.id, tipo, data: x.data, titulo,
    subtitulo: x.subtitulo == null ? null : textoLimpo(x.subtitulo, 240, { linha: true }),
    estado: x.estado === "publicada" ? "publicada" : "rascunho",
    publicadaEm: typeof x.publicada_em === "string" ? x.publicada_em : null,
    fotos: (Array.isArray(x.fotos) ? x.fotos.slice(0, 8) : []).flatMap((f): FotoAgenda[] => {
      if (!f || !ehUuidTexto(f.id) || typeof f.legenda !== "string" || f.legenda.length > 240 ||
          typeof f.incluir !== "boolean" || typeof f.vertical !== "boolean") return [];
      return [{ id: f.id, legenda: f.legenda, incluir: f.incluir, vertical: f.vertical }];
    }),
    blocos: blocosBrutos.slice(0, LIMITE_BLOCOS).map(parseBloco).filter((b): b is Bloco => b !== null),
    itens: itensBrutos.slice(0, LIMITE_ITENS).map(parseItem).filter((i): i is Item => i !== null),
    quiz: x.quiz == null ? null : parseQuiz(x.quiz),
  };
}

export function parseResumo(x: unknown): ResumoEdicao | null {
  if (!ehObjeto(x) || !ehUuidTexto(x.id) || !ehData(x.data)) return null;
  const tipo = x.tipo === "diaria" || x.tipo === "especial" ? x.tipo : null;
  const titulo = textoLimpo(x.titulo, 160, { linha: true });
  if (!tipo || titulo === null) return null;
  return { id: x.id, tipo, data: x.data, titulo, subtitulo: x.subtitulo == null ? null : textoLimpo(x.subtitulo, 240, { linha: true }), temQuiz: x.tem_quiz === true, respondida: x.respondida === true };
}

// ---------------------------------------------------------------------------
// Datas (AAAA-MM-DD, sem fuso: o dia da edição é o dia de Brasília)
// ---------------------------------------------------------------------------
const FORMATO_LONGO = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const FORMATO_CURTO = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
const FORMATO_SEMANA = new Intl.DateTimeFormat("pt-BR", { weekday: "long", timeZone: "UTC" });
const FORMATO_DIA = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", timeZone: "UTC" });
const FORMATO_MES = new Intl.DateTimeFormat("pt-BR", { month: "short", timeZone: "UTC" });
const meioDia = (iso: string) => new Date(`${iso}T12:00:00Z`);

export const dataLonga = (iso: string) => FORMATO_LONGO.format(meioDia(iso));
export const dataCurta = (iso: string) => FORMATO_CURTO.format(meioDia(iso));
export const diaDaSemana = (iso: string) => FORMATO_SEMANA.format(meioDia(iso));
export const diaDoMes = (iso: string) => FORMATO_DIA.format(meioDia(iso));
export const mesAbreviado = (iso: string) => FORMATO_MES.format(meioDia(iso)).replace(".", "");

/** Hoje no horário de Brasília, AAAA-MM-DD (usado só para limites do formulário; o banco é quem manda). */
export function hojeEmBrasilia(agora = new Date()): string {
  const partes = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "America/Sao_Paulo" }).format(agora);
  return partes;
}

export function somarDias(iso: string, dias: number): string {
  const d = meioDia(iso);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

export const ROTULO_SECAO = { hoje: "Hoje", clipping: "Clipping do dia", saude: "Saúde e bem-estar", outros: "Outros assuntos", quiz: "Quiz diário" } as const;
export const letra = (i: number) => String.fromCharCode(65 + i);
export const ehTipo = (v: unknown): v is TipoEdicao => v === "diaria" || v === "especial";
export { ehUuidTexto, ehData };

/** Escolhe a edição aberta por padrão em /agenda: a Diária mais nova da data mais recente; senão a primeira da lista. */
export function edicaoPadrao(lista: ResumoEdicao[]): ResumoEdicao | null {
  if (lista.length === 0) return null;
  const maisNova = lista[0].data;
  return lista.find((e) => e.data === maisNova && e.tipo === "diaria") ?? lista[0];
}
