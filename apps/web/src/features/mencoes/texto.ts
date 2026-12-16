// Mesma regra do banco (private.extrair_mencoes): @usuario vale no início ou depois de espaço/pontuação;
// 3 a 30 caracteres de a-z, 0-9, "_" e "." (ponto só entre trechos). O banco é quem decide de verdade; aqui só desenhamos o link.
export const RE_MENCAO = /(^|[^a-z0-9_.@])@([a-z0-9_]+(?:\.[a-z0-9_]+)*)/gi;

export type Trecho = { tipo: "texto"; valor: string } | { tipo: "mencao"; usuario: string; valor: string };

/** Divide o texto em trechos. Só vira "mencao" quem está em `validos` (marcados e ativos, informados pelo banco). */
export function segmentar(texto: string, validos: ReadonlySet<string>): Trecho[] {
  const saida: Trecho[] = [];
  let fim = 0;
  const re = new RegExp(RE_MENCAO.source, "gi");
  for (const m of texto.matchAll(re)) {
    const usuario = m[2].toLowerCase();
    if (m[2].length < 3 || m[2].length > 30 || !validos.has(usuario)) continue;
    const inicio = (m.index ?? 0) + m[1].length;
    if (inicio > fim) saida.push({ tipo: "texto", valor: texto.slice(fim, inicio) });
    saida.push({ tipo: "mencao", usuario, valor: texto.slice(inicio, inicio + 1 + m[2].length) });
    fim = inicio + 1 + m[2].length;
  }
  if (fim < texto.length) saida.push({ tipo: "texto", valor: texto.slice(fim) });
  return saida;
}

/** Para o autocompletar: acha o "@trecho" que termina na posição do cursor, ou null. */
export function mencaoEmDigitacao(texto: string, cursor: number): { inicio: number; consulta: string } | null {
  const ate = texto.slice(0, cursor);
  const m = /(?:^|[^a-z0-9_.@])@([a-z0-9_.]{0,30})$/i.exec(ate);
  if (!m) return null;
  return { inicio: cursor - m[1].length - 1, consulta: m[1].toLowerCase() };
}
