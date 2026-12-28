// Candidatas para conferência, nunca publicação automática.
// Coordenadas em pontos do PDF, eixo y para cima. Não recorta nem separa montagens.
export type CaixaFoto = { x: number; topo: number; largura: number; altura: number };
export type FotoImportada = { webp: string; vertical: boolean; legenda: string };

export function caixaFoto(m: readonly number[], pagina: number, largura: number, altura: number): CaixaFoto | null {
  const [w, b, c, h, x, y] = m;
  if (m.length !== 6 || !m.every(Number.isFinite) || b !== 0 || c !== 0 || w <= 0 || h <= 0) return null;
  const topo = altura - y - h;
  if (pagina === 1 && topo < altura * 0.28) return null;
  if (x < -1 || topo < -1 || x + w > largura + 1 || y < -1 || w < 90 || h < 52) return null;
  return { x, topo, largura: w, altura: h };
}

export function ordenarFotos<T extends CaixaFoto>(fotos: T[], largura: number) {
  const coluna = (f: T) => Number(f.x >= largura / 2);
  return [...fotos].sort((a, b) => coluna(a) - coluna(b) || a.topo - b.topo || a.x - b.x);
}

export function legendaIndicador(s: string) {
  return /\b(n[uú]mero|total|quantidade|acessos|aulas|atendimentos|indicador|percentual|chamados)\b/iu.test(s);
}
