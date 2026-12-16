// Identificação do jogador na tela de manutenção: o ícone (foto) de perfil, o @usuário e o nome da própria pessoa.
// A tela de manutenção não tem sessão nem chama o banco (ele pode estar em migração), então o app guarda uma cópia
// pequena da foto NESTE aparelho enquanto a pessoa está logada. Mesma política do feed offline: uma conta por aparelho,
// validade curta, apagado ao abrir /entrar (sair, sessão expirada, conta suspensa ou excluída). Nada disso vai a servidor.
// Lógica pura; o acesso ao localStorage fica nas funções `salvarIdentidade`/`lerIdentidade`/`limparIdentidade` no fim.

export const CHAVE_IDENTIDADE = "estagram.jogo.identidade.v1";
export const CHAVE_RECORDE = "estagram.jogo.recorde.v1";
export const VALIDADE_MS = 24 * 60 * 60 * 1000;
export const RENOVAR_APOS_MS = 6 * 60 * 60 * 1000;
export const LADO_FOTO = 64;
const MAX_FOTO_CARACTERES = 24_000;

export type Identidade = { v: 1; usuario: string; nome: string; foto: string | null; salvoEm: number };

// Só imagem em base64 gerada por nós (webp/png/jpeg): nunca outro esquema, nunca URL externa.
const FOTO_OK = /^data:image\/(?:webp|png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/;
// Mesmo formato de @usuário do cadastro (src/lib/validacao.ts).
const USUARIO_OK = /^[a-z0-9_][a-z0-9_.]{1,28}[a-z0-9_]$/;

export function fotoValida(valor: unknown): valor is string {
  return typeof valor === "string" && valor.length <= MAX_FOTO_CARACTERES && FOTO_OK.test(valor);
}

export function montarIdentidade(usuario: string, nome: string, foto: string | null, agora: number): Identidade {
  return { v: 1, usuario, nome: nome.slice(0, 80), foto: foto && fotoValida(foto) ? foto : null, salvoEm: agora };
}

// Lê o texto guardado com desconfiança (o navegador pode ter qualquer coisa nessa chave).
// Devolve null se vazio, malformado, de outra versão, vencido ou com data no futuro.
export function lerIdentidadeBruta(bruto: string | null, agora: number): Identidade | null {
  if (!bruto || bruto.length > MAX_FOTO_CARACTERES + 600) return null;
  let o: unknown;
  try {
    o = JSON.parse(bruto);
  } catch {
    return null;
  }
  if (typeof o !== "object" || o === null) return null;
  const r = o as Record<string, unknown>;
  if (r.v !== 1 || typeof r.usuario !== "string" || !USUARIO_OK.test(r.usuario)) return null;
  if (typeof r.nome !== "string" || r.nome.length > 80) return null;
  if (r.foto !== null && !fotoValida(r.foto)) return null;
  if (typeof r.salvoEm !== "number" || !Number.isFinite(r.salvoEm)) return null;
  if (r.salvoEm > agora + 60_000 || agora - r.salvoEm > VALIDADE_MS) return null;
  return { v: 1, usuario: r.usuario, nome: r.nome, foto: r.foto, salvoEm: r.salvoEm };
}

// Precisa renovar? Quando não há cópia, é de outra pessoa ou está velha.
export function precisaRenovar(atual: Identidade | null, usuario: string, agora: number): boolean {
  return !atual || atual.usuario !== usuario || agora - atual.salvoEm > RENOVAR_APOS_MS;
}

export function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  const a = partes[0]?.[0] ?? "?";
  const b = partes.length > 1 ? partes[partes.length - 1][0] : "";
  return (a + b).toUpperCase();
}

export function recordeValido(bruto: string | null): number {
  const n = Number(bruto);
  return Number.isInteger(n) && n > 0 && n <= 10_000_000 ? n : 0;
}

// --- acesso ao navegador (nunca lança: localStorage pode estar bloqueado ou cheio) ---

export function salvarIdentidade(i: Identidade): void {
  try {
    localStorage.setItem(CHAVE_IDENTIDADE, JSON.stringify(i));
  } catch {
    /* sem armazenamento: o jogo usa as iniciais */
  }
}

export function lerIdentidade(agora: number = Date.now()): Identidade | null {
  try {
    return lerIdentidadeBruta(localStorage.getItem(CHAVE_IDENTIDADE), agora);
  } catch {
    return null;
  }
}

export function limparIdentidade(): void {
  try {
    localStorage.removeItem(CHAVE_IDENTIDADE);
    localStorage.removeItem(CHAVE_RECORDE);
  } catch {
    /* nada a fazer */
  }
}

export function lerRecorde(): number {
  try {
    return recordeValido(localStorage.getItem(CHAVE_RECORDE));
  } catch {
    return 0;
  }
}

export function salvarRecorde(pontos: number): void {
  try {
    if (pontos > lerRecorde()) localStorage.setItem(CHAVE_RECORDE, String(Math.floor(pontos)));
  } catch {
    /* nada a fazer */
  }
}
