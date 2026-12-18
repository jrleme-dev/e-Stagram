// Datas do feed. Calculadas no servidor (componente de servidor), então não há divergência de hidratação.
const FUSO = "America/Sao_Paulo";

export function quandoAbsoluto(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeStyle: "short", timeZone: FUSO }).format(d);
}

export function quandoRelativo(iso: string, agora: Date = new Date()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const seg = Math.max(0, Math.floor((agora.getTime() - d.getTime()) / 1000));
  if (seg < 60) return "agora";
  const min = Math.floor(seg / 60);
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h`;
  const dias = Math.floor(h / 24);
  if (dias < 7) return `há ${dias} ${dias === 1 ? "dia" : "dias"}`;
  const mesmoAno = new Intl.DateTimeFormat("en", { year: "numeric", timeZone: FUSO }).format(d) ===
    new Intl.DateTimeFormat("en", { year: "numeric", timeZone: FUSO }).format(agora);
  return new Intl.DateTimeFormat("pt-BR", mesmoAno ? { day: "numeric", month: "short", timeZone: FUSO } : { day: "numeric", month: "short", year: "numeric", timeZone: FUSO }).format(d);
}

// Agrupamento das notificações (v2.0 NOT-01): dias de calendário no fuso de São Paulo.
export type GrupoTempo = "Hoje" | "Ontem" | "Esta semana" | "Anteriores";
export function grupoDeTempo(iso: string, agora: Date = new Date()): GrupoTempo {
  const dia = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: FUSO }).format(d);
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Anteriores";
  const a = Date.parse(dia(agora));
  const b = Date.parse(dia(d));
  const dias = Math.round((a - b) / 86_400_000);
  if (dias <= 0) return "Hoje";
  if (dias === 1) return "Ontem";
  if (dias < 7) return "Esta semana";
  return "Anteriores";
}
