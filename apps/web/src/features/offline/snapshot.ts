// Último feed salvo para leitura offline (política aprovada pelo dono em 15/12/2026):
// só texto e dados do post, uma única conta por aparelho, validade de 24 horas, sem imagens (as URLs assinadas
// expiram e fotos privadas não ficam no aparelho). Apagado ao abrir /entrar (sair, sessão expirada, conta suspensa
// ou excluída). Lógica pura: o acesso ao localStorage fica nas funções `salvar`/`ler` no fim do arquivo.
import type { AbaFeed, PostView } from "@/features/feed/tipos";

export const CHAVE_SNAPSHOT = "estagram.feed.offline.v1";
export const VALIDADE_MS = 24 * 60 * 60 * 1000;
export const MAX_POSTS = 20;

export type PostSalvo = {
  id: string;
  autor: { nome: string; usuario: string; cargo?: string };
  texto: string;
  quandoAbsoluto: string;
  editado: boolean;
  imagens: number;
  curtidas?: number;
  comentarios?: number;
};

export type Snapshot = { v: 1; uid: string; aba: AbaFeed; salvoEm: number; posts: PostSalvo[] };

export function montarSnapshot(uid: string, aba: AbaFeed, posts: PostView[], agora: number): Snapshot {
  return {
    v: 1,
    uid,
    aba,
    salvoEm: agora,
    posts: posts.slice(0, MAX_POSTS).map((p) => ({
      id: p.id,
      autor: { nome: p.autor.nome, usuario: p.autor.usuario, ...(p.autor.cargo ? { cargo: p.autor.cargo } : {}) },
      texto: p.texto,
      quandoAbsoluto: p.quandoAbsoluto,
      editado: p.editado === true,
      imagens: p.midias.length,
      ...(p.curtidas !== undefined ? { curtidas: p.curtidas } : {}),
      ...(p.comentarios !== undefined ? { comentarios: p.comentarios } : {}),
    })),
  };
}

const texto = (v: unknown, max: number): v is string => typeof v === "string" && v.length <= max;
const inteiro = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 1_000_000;

function postValido(p: unknown): p is PostSalvo {
  if (typeof p !== "object" || p === null) return false;
  const o = p as Record<string, unknown>;
  const a = o.autor as Record<string, unknown> | null;
  return (
    texto(o.id, 64) && texto(o.texto, 4000) && texto(o.quandoAbsoluto, 100) && typeof o.editado === "boolean" && inteiro(o.imagens) &&
    typeof a === "object" && a !== null && texto(a.nome, 200) && texto(a.usuario, 60) && (a.cargo === undefined || texto(a.cargo, 200)) &&
    (o.curtidas === undefined || inteiro(o.curtidas)) && (o.comentarios === undefined || inteiro(o.comentarios))
  );
}

// Lê o texto guardado com desconfiança (o navegador do usuário pode ter qualquer coisa nessa chave).
// Devolve null se estiver vazio, malformado, de outra versão, vencido ou com data no futuro.
export function lerSnapshot(bruto: string | null, agora: number): Snapshot | null {
  const s = analisarSnapshot(bruto);
  if (!s) return null;
  if (s.salvoEm > agora + 60_000 || agora - s.salvoEm > VALIDADE_MS) return null;
  return s;
}

// Só o formato (sem olhar o relógio). Para texto que acabou de passar por `lerSnapshot`/`lerBrutoValido`.
export function analisarSnapshot(bruto: string | null): Snapshot | null {
  if (!bruto || bruto.length > 500_000) return null;
  let o: unknown;
  try {
    o = JSON.parse(bruto);
  } catch {
    return null;
  }
  if (typeof o !== "object" || o === null) return null;
  const s = o as Record<string, unknown>;
  if (s.v !== 1 || !texto(s.uid, 64) || (s.aba !== "seguindo" && s.aba !== "geral")) return null;
  if (typeof s.salvoEm !== "number" || !Number.isFinite(s.salvoEm)) return null;
  if (!Array.isArray(s.posts) || s.posts.length > MAX_POSTS || !s.posts.every(postValido)) return null;
  return { v: 1, uid: s.uid, aba: s.aba, salvoEm: s.salvoEm, posts: s.posts };
}

// --- acesso ao navegador (nunca lança: armazenamento pode estar bloqueado ou cheio) ---

export function salvarSnapshot(snap: Snapshot): void {
  try {
    // Uma conta por aparelho: salvar para outra conta substitui tudo (nada da conta anterior sobra).
    localStorage.setItem(CHAVE_SNAPSHOT, JSON.stringify(snap));
  } catch {
    // sem espaço ou bloqueado: o offline só fica indisponível
  }
}

export function limparSnapshot(): void {
  try {
    localStorage.removeItem(CHAVE_SNAPSHOT);
  } catch {
    // ignora
  }
}

export function lerBrutoValido(agora: number): string | null {
  try {
    const bruto = localStorage.getItem(CHAVE_SNAPSHOT);
    return lerSnapshot(bruto, agora) ? bruto : null;
  } catch {
    return null;
  }
}
