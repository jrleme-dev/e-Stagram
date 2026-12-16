export type Cores = {
  piso: string; pilar: string; borda: string; caixa: string; bomba: string; faisca: string; balao: string;
  texto: string; sobre: string; destaque: string; confete: string[];
};

// Canvas não enxerga variáveis CSS: lê os tokens semânticos do design (nenhuma cor literal aqui).
export function lerCores(el: Element): Cores {
  const c = getComputedStyle(el);
  const v = (nome: string) => c.getPropertyValue(nome).trim() || "currentColor";
  return {
    piso: v("--bg-surface"), pilar: v("--bg-raised"), borda: v("--border-control"), caixa: v("--status-warning"),
    bomba: v("--text-primary"), faisca: v("--status-warning"), balao: v("--status-error"), texto: v("--text-primary"),
    sobre: v("--action-on"), destaque: v("--action-primary"),
    confete: [v("--action-primary"), v("--status-error"), v("--status-success"), v("--status-warning"), v("--accent-info")],
  };
}
