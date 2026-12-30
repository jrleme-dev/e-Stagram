// Regras da faixa "Próximos eventos" no topo do feed (ticket 70). Lógica pura: recebe o que o banco já autorizou e o instante
// de referência da abertura do feed. Dias sempre no calendário de Brasília.
import { dataCurtaSP, dataSP, horaSP, opcaoDisponivel, type Lembrete, type ResumoEvento } from "./tipos.ts";

export const DIAS_FAIXA = 14;
export const MAX_FAIXA = 5;

/** Só o que o cartão usa: sem capa, descrição, post nem identidade de quem criou. */
export type EventoNaFaixa = Pick<ResumoEvento, "id" | "titulo" | "inicio" | "fim" | "terminaEm" | "diaInteiro" | "local" | "meuLembrete" | "instanteVespera" | "instanteNoDia">;

/** Diferença em dias do calendário de Brasília entre o início e o instante de referência (negativo = começou em outro dia). */
export function diasAte(inicio: string, agora: Date): number {
  return Math.round((Date.parse(dataSP(inicio)) - Date.parse(dataSP(agora.toISOString()))) / 86_400_000);
}

/**
 * Em andamento ou começando até D+14, no máximo 5. Quem começou antes de hoje vai para o fim (um evento de 30 dias não pode
 * ocupar o primeiro lugar o mês inteiro). O corte é a última etapa.
 */
export function selecionarFaixa(eventos: readonly ResumoEvento[], agora: Date): EventoNaFaixa[] {
  const t = agora.getTime();
  return eventos
    .filter((e) => e.estado === "ativo" && Date.parse(e.terminaEm) > t && diasAte(e.inicio, agora) <= DIAS_FAIXA)
    .map((e) => ({ e, antigo: diasAte(e.inicio, agora) < 0 ? 1 : 0 }))
    .sort((a, b) => a.antigo - b.antigo || Date.parse(a.e.inicio) - Date.parse(b.e.inicio) || (a.e.id < b.e.id ? -1 : 1))
    .slice(0, MAX_FAIXA)
    .map(({ e }) => ({
      id: e.id, titulo: e.titulo, inicio: e.inicio, fim: e.fim, terminaEm: e.terminaEm, diaInteiro: e.diaInteiro, local: e.local,
      meuLembrete: e.meuLembrete, instanteVespera: e.instanteVespera, instanteNoDia: e.instanteNoDia,
    }));
}

export type Proximidade = { tipo: "agora" | "hoje" | "amanha" | "dias"; rotulo: string };
export function proximidade(inicio: string, agora: Date): Proximidade {
  if (Date.parse(inicio) <= agora.getTime()) return { tipo: "agora", rotulo: "Acontecendo agora" };
  const d = diasAte(inicio, agora);
  if (d <= 0) return { tipo: "hoje", rotulo: "Hoje" };
  if (d === 1) return { tipo: "amanha", rotulo: "Amanhã" };
  return { tipo: "dias", rotulo: `Em ${d} dias` };
}

/** Horário curto do cartão (a data do início já está no quadro ao lado): "09:00 – 11:00", "14:00 · até 02/01 às 17:00", "Dia inteiro · até 02/01". */
export function horarioCurto(e: { inicio: string; fim: string | null; diaInteiro: boolean }): string {
  const outroDia = e.fim !== null && dataSP(e.fim) !== dataSP(e.inicio);
  const diaFim = e.fim ? dataCurtaSP(e.fim).slice(0, 5) : "";
  if (e.diaInteiro) return outroDia ? `Dia inteiro · até ${diaFim}` : "Dia inteiro";
  if (!e.fim) return horaSP(e.inicio);
  return outroDia ? `${horaSP(e.inicio)} · até ${diaFim} às ${horaSP(e.fim)}` : `${horaSP(e.inicio)} – ${horaSP(e.fim)}`;
}

/** Sem lembrete salvo e com os dois horários vencidos, o botão não teria o que fazer. */
export function podeLembrar(lembrete: Lembrete, instanteVespera: string, instanteNoDia: string, agora: Date): boolean {
  return lembrete.vespera || lembrete.noDia || opcaoDisponivel(instanteVespera, agora) || opcaoDisponivel(instanteNoDia, agora);
}
