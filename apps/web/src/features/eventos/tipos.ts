// Tipos, validação e formatação de Eventos (ticket 50). Sem "server-only": serve ao servidor, ao navegador e aos testes.
// Tudo que vem do banco passa pelos parsers abaixo antes de chegar à tela: só texto simples (o React escapa), formas conhecidas.
import { ehUuidTexto, textoLimpo } from "../agenda/tipos.ts";

export const FUSO = "America/Sao_Paulo";
export type EstadoEvento = "ativo" | "cancelado";
export type Lembrete = { vespera: boolean; noDia: boolean };
export type AbaEventos = "proximos" | "passados";

export const LIMITES = { titulo: 120, descricao: 2000, local: 120, link: 300, endereco: 200 } as const;
export const ENDERECO_MIN = 5;

export type CapaEvento = { path: string; largura: number; altura: number; alt: string | null };

/** Linha da lista e cartão do feed. */
export type ResumoEvento = {
  id: string;
  titulo: string;
  inicio: string;
  fim: string | null;
  terminaEm: string;
  diaInteiro: boolean;
  local: string;
  estado: EstadoEvento;
  trecho: string;
  capaPath: string | null;
  postId: string | null;
  meuLembrete: Lembrete;
  instanteVespera: string;
  instanteNoDia: string;
};

export type Evento = {
  id: string;
  titulo: string;
  descricao: string;
  inicio: string;
  fim: string | null;
  terminaEm: string;
  diaInteiro: boolean;
  local: string;
  /** Endereço opcional (5 a 200 caracteres, uma linha); o botão "Abrir no mapa" monta a busca a partir dele. */
  endereco: string | null;
  link: string | null;
  estado: EstadoEvento;
  canceladoEm: string | null;
  totalLembretes: number;
  postId: string | null;
  capa: CapaEvento | null;
  organizador: { id: string; usuario: string; nome: string } | null;
  meuLembrete: Lembrete | null;
  podeGerir: boolean;
  instanteVespera: string;
  instanteNoDia: string;
};

/** O que o feed leva em cada post de evento (a capa é a imagem do próprio post). */
export type EventoNoFeed = Omit<ResumoEvento, "capaPath" | "postId" | "meuLembrete"> & { meuLembrete: Lembrete | null };

export type LembreteMeu = { eventoId: string; titulo: string; inicio: string; diaInteiro: boolean; lembrete: Lembrete; instanteVespera: string; instanteNoDia: string };

// ---------------------------------------------------------------------------
// Parsers (nunca confiam na forma do que vem do banco)
// ---------------------------------------------------------------------------
type Obj = Record<string, unknown>;
const ehObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const ehInstante = (v: unknown): v is string => typeof v === "string" && v.length >= 20 && v.length <= 40 && !Number.isNaN(Date.parse(v));

const RE_LINK = /^https:\/\/[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:[0-9]{1,5})?([/?#][^\s<>"']*)?$/;
/** Link de evento: só https, sem usuário@, sem espaço; espelha o banco. Qualquer outra coisa vira "sem link". */
export function linkSeguro(v: unknown): string | null {
  if (typeof v !== "string" || v.length === 0 || v.length > LIMITES.link || !RE_LINK.test(v)) return null;
  try {
    const u = new URL(v);
    return u.protocol === "https:" && u.username === "" && u.password === "" ? v : null;
  } catch {
    return null;
  }
}

/** Endereço do banco: só texto de uma linha, 5 a 200 caracteres; qualquer outra coisa vira "sem endereço". */
export function enderecoSeguro(v: unknown): string | null {
  const t = textoLimpo(v, LIMITES.endereco, { linha: true });
  return t !== null && Array.from(t).length >= ENDERECO_MIN ? t : null;
}

/** Link de busca no mapa para o endereço. Só o endereço vai na URL (codificado); nada de coordenadas nem chave de API. */
export function linkMapa(endereco: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(endereco)}`;
}

function lembreteDe(v: unknown): Lembrete | null {
  if (!ehObj(v) || (v.vespera !== true && v.vespera !== false) || (v.no_dia !== true && v.no_dia !== false)) return null;
  return { vespera: v.vespera, noDia: v.no_dia };
}

function baseDe(l: Obj) {
  const titulo = textoLimpo(l.titulo, LIMITES.titulo, { linha: true });
  const local = textoLimpo(l.local, LIMITES.local, { linha: true });
  if (!ehUuidTexto(l.id) || titulo === null || local === null) return null;
  if (!ehInstante(l.inicio) || !ehInstante(l.termina_em) || typeof l.dia_inteiro !== "boolean") return null;
  if (l.fim != null && !ehInstante(l.fim)) return null;
  if (l.estado !== "ativo" && l.estado !== "cancelado") return null;
  if (!ehInstante(l.instante_vespera) || !ehInstante(l.instante_no_dia)) return null;
  return {
    id: l.id, titulo, local, inicio: l.inicio, fim: l.fim == null ? null : (l.fim as string), terminaEm: l.termina_em, diaInteiro: l.dia_inteiro,
    estado: l.estado as EstadoEvento, instanteVespera: l.instante_vespera, instanteNoDia: l.instante_no_dia,
  };
}

export function parseResumo(l: Obj): ResumoEvento | null {
  const b = baseDe(l);
  if (!b) return null;
  const trecho = l.descricao_trecho == null ? "" : (textoLimpo(l.descricao_trecho, 200, { vazio: true }) ?? "");
  return {
    ...b, trecho,
    capaPath: typeof l.capa_path === "string" && l.capa_path.length <= 200 ? l.capa_path : null,
    postId: ehUuidTexto(l.post_id) ? l.post_id : null,
    meuLembrete: { vespera: l.vespera === true, noDia: l.no_dia === true },
  };
}

export function parseEventoNoFeed(v: unknown): EventoNoFeed | null {
  if (!ehObj(v)) return null;
  const b = baseDe(v);
  if (!b) return null;
  return { ...b, trecho: v.trecho == null ? "" : (textoLimpo(v.trecho, 200, { vazio: true }) ?? ""), meuLembrete: lembreteDe(v.meu_lembrete) };
}

export function parseEvento(v: unknown): Evento | null {
  if (!ehObj(v)) return null;
  const b = baseDe({ ...v, instante_vespera: v.instante_vespera, instante_no_dia: v.instante_no_dia });
  if (!b) return null;
  const descricao = textoLimpo(v.descricao, LIMITES.descricao, { vazio: true }) ?? "";
  const capaBruta = ehObj(v.capa) ? v.capa : null;
  const capa: CapaEvento | null =
    capaBruta && typeof capaBruta.path === "string" && capaBruta.path.length <= 200 && Number.isInteger(capaBruta.largura) && Number.isInteger(capaBruta.altura)
      ? { path: capaBruta.path, largura: capaBruta.largura as number, altura: capaBruta.altura as number, alt: typeof capaBruta.alt === "string" ? capaBruta.alt.slice(0, 200) : null }
      : null;
  const org = ehObj(v.criado_por) ? v.criado_por : null;
  const organizador =
    org && ehUuidTexto(org.id) && typeof org.usuario === "string" && typeof org.nome === "string"
      ? { id: org.id, usuario: org.usuario.slice(0, 40), nome: org.nome.slice(0, 80) }
      : null;
  return {
    ...b, descricao, endereco: enderecoSeguro(v.endereco), link: linkSeguro(v.link), capa, organizador,
    canceladoEm: ehInstante(v.cancelado_em) ? v.cancelado_em : null,
    totalLembretes: typeof v.total_lembretes === "number" && Number.isInteger(v.total_lembretes) && v.total_lembretes >= 0 ? v.total_lembretes : 0,
    postId: ehUuidTexto(v.post_id) ? v.post_id : null,
    meuLembrete: lembreteDe(v.meu_lembrete),
    podeGerir: v.pode_gerir === true,
  };
}

export function parseLembreteMeu(l: Obj): LembreteMeu | null {
  const titulo = textoLimpo(l.titulo, LIMITES.titulo, { linha: true });
  if (!ehUuidTexto(l.evento_id) || titulo === null || !ehInstante(l.inicio) || typeof l.dia_inteiro !== "boolean") return null;
  if (!ehInstante(l.instante_vespera) || !ehInstante(l.instante_no_dia)) return null;
  return {
    eventoId: l.evento_id, titulo, inicio: l.inicio, diaInteiro: l.dia_inteiro, lembrete: { vespera: l.vespera === true, noDia: l.no_dia === true },
    instanteVespera: l.instante_vespera, instanteNoDia: l.instante_no_dia,
  };
}

// ---------------------------------------------------------------------------
// Datas (sempre no fuso de Brasília; o servidor é quem decide os horários de verdade)
// ---------------------------------------------------------------------------
const fmtDataCurta = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, day: "2-digit", month: "2-digit", year: "numeric" });
const fmtDiaSemana = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, weekday: "long" });
const fmtDiaSemanaCurto = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, weekday: "short" });
const fmtMes = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, month: "short" });
const fmtMesLongo = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, month: "long", year: "numeric" });
const fmtHora = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit", hour12: false });
const fmtDia = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, day: "2-digit" });
const fmtISO = new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit" });

/** AAAA-MM-DD no fuso de Brasília. */
export const dataSP = (iso: string) => fmtISO.format(new Date(iso));
export const horaSP = (iso: string) => fmtHora.format(new Date(iso)).replace(/^24/, "00");
export const diaSP = (iso: string) => fmtDia.format(new Date(iso));
export const mesCurtoSP = (iso: string) => fmtMes.format(new Date(iso)).replace(".", "").toUpperCase();
export const diaSemanaSP = (iso: string) => fmtDiaSemana.format(new Date(iso));
export const dataCurtaSP = (iso: string) => fmtDataCurta.format(new Date(iso));
export const mesAnoSP = (iso: string) => {
  const t = fmtMesLongo.format(new Date(iso));
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

type Datas = { inicio: string; fim: string | null; diaInteiro: boolean };

/** "quarta-feira, 24/12/2026 · 14:00 – 17:00" / "… · Dia inteiro" / intervalo de dias. */
export function rotuloQuando(e: Datas, comSemana = true): string {
  const sem = comSemana ? `${diaSemanaSP(e.inicio)}, ` : "";
  if (e.diaInteiro) {
    if (e.fim && dataSP(e.fim) !== dataSP(e.inicio)) return `${maiuscula(sem)}${dataCurtaSP(e.inicio)} a ${dataCurtaSP(e.fim)} · Dia inteiro`;
    return `${maiuscula(sem)}${dataCurtaSP(e.inicio)} · Dia inteiro`;
  }
  if (!e.fim) return `${maiuscula(sem)}${dataCurtaSP(e.inicio)} · ${horaSP(e.inicio)}`;
  if (dataSP(e.fim) === dataSP(e.inicio)) return `${maiuscula(sem)}${dataCurtaSP(e.inicio)} · ${horaSP(e.inicio)} – ${horaSP(e.fim)}`;
  return `${maiuscula(sem)}${dataCurtaSP(e.inicio)} ${horaSP(e.inicio)} – ${dataCurtaSP(e.fim)} ${horaSP(e.fim)}`;
}

/** Texto curto de um horário de lembrete: "terça-feira, 23/12 às 17:00". */
export function rotuloInstante(iso: string): string {
  return `${diaSemanaSP(iso)}, ${dataCurtaSP(iso).slice(0, 5)} às ${horaSP(iso)}`;
}

export const semanaCurtaSP = (iso: string) => fmtDiaSemanaCurto.format(new Date(iso)).replace(".", "");

export type Situacao = "proximo" | "andamento" | "encerrado" | "cancelado";
export function situacao(e: { inicio: string; terminaEm: string; estado: EstadoEvento }, agora: Date): Situacao {
  if (e.estado === "cancelado") return "cancelado";
  const t = agora.getTime();
  if (Date.parse(e.terminaEm) <= t) return "encerrado";
  if (Date.parse(e.inicio) <= t) return "andamento";
  return "proximo";
}

/** Cada opção só pode ser ligada enquanto o horário dela ainda não passou (o banco confere de novo). */
export const opcaoDisponivel = (instante: string, agora: Date) => Date.parse(instante) > agora.getTime();

// ---------------------------------------------------------------------------
// Formulário: converte "AAAA-MM-DD" + "HH:MM" (horário de Brasília, sem horário de verão desde 2019) em instante ISO.
// ---------------------------------------------------------------------------
export const DESLOCAMENTO_SP = "-03:00";
const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;
const RE_HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

export function instanteDe(data: string, hora: string): string | null {
  if (!RE_DATA.test(data) || !RE_HORA.test(hora)) return null;
  const t = Date.parse(`${data}T${hora}:00${DESLOCAMENTO_SP}`);
  if (Number.isNaN(t)) return null;
  const d = new Date(t);
  return dataSP(d.toISOString()) === data ? d.toISOString() : null; // recusa 31/02 etc.
}

export function partesDoInstante(iso: string): { data: string; hora: string } {
  return { data: dataSP(iso), hora: horaSP(iso) };
}

export type CamposForm = {
  titulo: string; descricao: string; diaInteiro: boolean; dataInicio: string; horaInicio: string; dataFim: string; horaFim: string; local: string; endereco: string; link: string;
};
export type ErrosForm = Partial<Record<"titulo" | "descricao" | "inicio" | "fim" | "local" | "endereco" | "link", string>>;

const CONTROLE = /[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/;
const contar = (t: string) => Array.from(t).length;

/** Valida o formulário e devolve os valores prontos para o servidor (o banco valida tudo de novo). */
export function validarForm(c: CamposForm, agora: Date): { ok: true; inicio: string; fim: string | null } | { ok: false; erros: ErrosForm } {
  const erros: ErrosForm = {};
  const titulo = c.titulo.trim();
  if (contar(titulo) < 3) erros.titulo = "Dê um título de pelo menos 3 caracteres.";
  else if (contar(titulo) > LIMITES.titulo || /[\n\t]/.test(titulo) || CONTROLE.test(titulo)) erros.titulo = `Use até ${LIMITES.titulo} caracteres, em uma linha.`;
  if (contar(c.descricao.trim()) > LIMITES.descricao || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(c.descricao)) erros.descricao = `A descrição passa de ${LIMITES.descricao} caracteres ou tem caracteres não permitidos.`;
  const local = c.local.trim();
  if (contar(local) < 2) erros.local = "Informe o local.";
  else if (contar(local) > LIMITES.local || /[\n\t]/.test(local) || CONTROLE.test(local)) erros.local = `Use até ${LIMITES.local} caracteres, em uma linha.`;
  const endereco = c.endereco.trim();
  if (endereco !== "" && (contar(endereco) < ENDERECO_MIN || contar(endereco) > LIMITES.endereco || /[\n\t]/.test(endereco) || CONTROLE.test(endereco))) {
    erros.endereco = `Informe o endereço completo (de ${ENDERECO_MIN} a ${LIMITES.endereco} caracteres, em uma linha) ou deixe em branco.`;
  }
  const link = c.link.trim();
  if (link !== "" && linkSeguro(link) === null) erros.link = "Use um endereço https:// completo, sem espaços nem usuário@.";

  const horaI = c.diaInteiro ? "00:00" : c.horaInicio;
  const inicio = instanteDe(c.dataInicio, horaI);
  if (!inicio) erros.inicio = c.diaInteiro ? "Escolha a data." : "Escolha a data e a hora de início.";
  let fim: string | null = null;
  const temFim = c.dataFim !== "" || (!c.diaInteiro && c.horaFim !== "");
  if (temFim) {
    // Sem data final, o fim vale para o mesmo dia do início.
    const dFim = c.dataFim !== "" ? c.dataFim : c.dataInicio;
    fim = instanteDe(dFim, c.diaInteiro ? "00:00" : c.horaFim);
    if (!fim) erros.fim = c.diaInteiro ? "Escolha uma data final válida." : "Escolha a data e a hora de término.";
    else if (inicio && (c.diaInteiro ? dataSP(fim) < dataSP(inicio) : Date.parse(fim) <= Date.parse(inicio))) {
      erros.fim = "O término precisa ser depois do início.";
    }
  }
  if (inicio && !erros.fim) {
    const termina = c.diaInteiro
      ? Date.parse(instanteDe(proximoDia(dataSP(fim ?? inicio)), "00:00") ?? inicio)
      : Date.parse(fim ?? inicio);
    if (termina <= agora.getTime()) erros.inicio = "O evento precisa terminar no futuro.";
    if (Date.parse(inicio) > agora.getTime() + 2 * 365 * 24 * 3600 * 1000) erros.inicio = "Escolha uma data nos próximos 2 anos.";
    if (fim && Date.parse(fim) - Date.parse(inicio) > 31 * 24 * 3600 * 1000) erros.fim = "A duração máxima é de 30 dias.";
  }
  return Object.keys(erros).length > 0 ? { ok: false, erros } : { ok: true, inicio: inicio as string, fim };
}

export function proximoDia(data: string): string {
  const [a, m, d] = data.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + 1)).toISOString().slice(0, 10);
}

export function agruparPorMes<T extends { inicio: string }>(itens: T[]): Array<{ mes: string; itens: T[] }> {
  const grupos: Array<{ mes: string; itens: T[] }> = [];
  for (const i of itens) {
    const mes = mesAnoSP(i.inicio);
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.mes === mes) ultimo.itens.push(i);
    else grupos.push({ mes, itens: [i] });
  }
  return grupos;
}

/**
 * Parâmetros de `evento_criar`/`evento_editar`. O PostgREST só acha a função se TODOS os parâmetros sem valor padrão
 * vierem na chamada (fim e link não têm padrão no banco), e o supabase-js omite o que é `undefined`. Por isso o que
 * está vazio vai sempre como `null` explícito: nunca omitir chave.
 */
export function parametrosEvento(l: {
  titulo: string; descricao: string; inicio: string; fim: string | null; diaInteiro: boolean; local: string; endereco?: string | null; link: string | null;
}, capa: CapaEvento | null) {
  return {
    p_titulo: l.titulo, p_descricao: l.descricao, p_inicio: l.inicio, p_fim: l.fim ?? null,
    p_dia_inteiro: l.diaInteiro, p_local: l.local, p_link: l.link ?? null, p_capa: capa ?? null,
    // Texto vazio = sem endereço (na edição, remove); nunca omitir a chave nem mandar null (null = "manter", só para apps antigos).
    p_endereco: (l.endereco ?? "").trim(),
  };
}
