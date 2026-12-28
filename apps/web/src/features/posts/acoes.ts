"use server";

import { criarClienteServidor } from "@/lib/supabase/servidor";
import { MENSAGENS_TEMA, idTemaOuNulo } from "@/features/temas/catalogo";

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MENSAGENS: Record<string, string> = {
  janela_expirada: "O prazo de 30 minutos para editar já passou.",
  post_nao_encontrado: "Este post não está mais disponível.",
  post_vazio: "O post não pode ficar sem texto e sem imagem.",
  texto_invalido: "O texto tem caracteres não permitidos ou passa de 280 caracteres.",
  mencoes_excesso: "Marque no máximo 5 pessoas por publicação.",
  limite_mencoes: "Você atingiu o limite de 30 marcações por dia. Tente de novo mais tarde.",
  limite_todos: "Você já usou o @todos 3 vezes nas últimas 24 horas. Tente de novo mais tarde.",
  ...MENSAGENS_TEMA,
};
const GENERICO = "Não foi possível concluir. Tente de novo em instantes.";

export type Resultado = { ok: true } | { ok: false; erro: string };

function traduzir(mensagem: string): string {
  const chave = Object.keys(MENSAGENS).find((k) => mensagem.includes(k));
  return chave ? MENSAGENS[chave] : GENERICO;
}

// Dono, janela de 30 minutos e validação do texto são do banco. Para quem não é dono o erro é o mesmo de "não existe".
// `tema`: undefined = não mexe; null = tira o tema; id = aplica (ticket 68). O teto de 3 aplicações por 24 h é do banco.
export async function editarPost(id: unknown, texto: unknown, tema?: unknown): Promise<Resultado> {
  if (typeof id !== "string" || !RE_UUID.test(id) || typeof texto !== "string" || texto.length > 2000) return { ok: false, erro: GENERICO };
  let argsTema: { p_tema?: string; p_mudar_tema: boolean } = { p_mudar_tema: false };
  if (tema !== undefined) {
    const valido = tema === null ? null : idTemaOuNulo(tema);
    if (tema !== null && valido === null) return { ok: false, erro: MENSAGENS_TEMA.tema_invalido };
    argsTema = { ...(valido ? { p_tema: valido } : {}), p_mudar_tema: true };
  }
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("editar_post", { p_id: id, p_texto: texto, ...argsTema });
  return error ? { ok: false, erro: traduzir(error.message) } : { ok: true };
}

export async function removerPost(id: unknown): Promise<Resultado> {
  if (typeof id !== "string" || !RE_UUID.test(id)) return { ok: false, erro: GENERICO };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("remover_post", { p_id: id });
  return error ? { ok: false, erro: traduzir(error.message) } : { ok: true };
}
