import "server-only";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { aniversarioDoPerfil } from "@/features/aniversarios/dados";
import type { DataAniversario } from "@/features/aniversarios/tipos";
import { normalizarUsuario, usuarioValido } from "@/lib/validacao";

export type PerfilView = {
  id: string;
  usuario: string;
  nome: string;
  bio: string;
  cargo: string | null;
  setor: string | null;
  seguidores: number;
  seguindo: number;
  /** Total de posts visíveis para quem olha (a mesma RLS do feed). */
  publicacoes: number;
  /** Só se há foto: o caminho do arquivo nunca sai do servidor. */
  temFoto: boolean;
  euSigo: boolean;
  meSegue: boolean;
  ehEu: boolean;
  /** Só vem preenchido para a própria pessoa e para seguidores mútuos (o banco devolve vazio nos outros casos). */
  aniversario: DataAniversario | null;
};

// O @usuario vem da URL: valida o formato antes de consultar. A RLS esconde perfis suspensos/desativados
// (e o e-mail nem é selecionado: só o administrador o vê, e nesta tela ninguém precisa dele).
export async function buscarPerfil(usuarioBruto: string, meuId: string): Promise<PerfilView | null> {
  const usuario = normalizarUsuario(decodeURIComponent(usuarioBruto));
  if (!usuarioValido(usuario)) return null;
  const supabase = await criarClienteServidor();
  const { data: p } = await supabase
    .from("perfil")
    .select("id, usuario, nome, bio, cargo, setor, avatar_path")
    .eq("usuario", usuario)
    .maybeSingle();
  if (!p) return null;

  const [seguidores, seguindo, sigo, segueMe, posts, aniversario] = await Promise.all([
    supabase.from("seguidor").select("seguidor_id", { count: "exact", head: true }).eq("seguido_id", p.id),
    supabase.from("seguidor").select("seguido_id", { count: "exact", head: true }).eq("seguidor_id", p.id),
    supabase.from("seguidor").select("seguido_id", { head: true, count: "exact" }).eq("seguidor_id", meuId).eq("seguido_id", p.id),
    supabase.from("seguidor").select("seguido_id", { head: true, count: "exact" }).eq("seguidor_id", p.id).eq("seguido_id", meuId),
    supabase.from("post").select("id", { head: true, count: "exact" }).eq("autor_id", p.id),
    aniversarioDoPerfil(supabase, p.id),
  ]);
  const { avatar_path: caminhoFoto, ...resto } = p;
  return {
    ...resto,
    temFoto: Boolean(caminhoFoto),
    publicacoes: posts.count ?? 0,
    seguidores: seguidores.count ?? 0,
    seguindo: seguindo.count ?? 0,
    euSigo: (sigo.count ?? 0) > 0,
    meSegue: (segueMe.count ?? 0) > 0,
    ehEu: p.id === meuId,
    aniversario,
  };
}
