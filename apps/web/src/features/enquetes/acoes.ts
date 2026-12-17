"use server";

import { criarClienteServidor } from "@/lib/supabase/servidor";
import { lerEnquete, type EnqueteView } from "./tipos";

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MENSAGENS: Record<string, string> = {
  enquete_encerrada: "Esta enquete já foi encerrada.",
  limite_votos: "Muitos votos seguidos. Aguarde um minuto.",
  alvo_nao_encontrado: "Esta enquete não está mais disponível.",
  opcao_invalida: "Essa opção não existe mais. Atualize a página.",
  sem_permissao: "Sua conta não pode votar agora.",
};
const GENERICO = "Não foi possível registrar o voto. Tente de novo.";

export type ResultadoEnquete = { ok: true; enquete: EnqueteView } | { ok: false; erro: string };

// Permissão, limite, voto único e o que cada um pode ver são do banco; aqui só validamos o formato e traduzimos o erro.
export async function votarEnquete(post: unknown, opcao: unknown): Promise<ResultadoEnquete> {
  if (typeof post !== "string" || typeof opcao !== "string" || !RE_UUID.test(post) || !RE_UUID.test(opcao)) return { ok: false, erro: GENERICO };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("votar_enquete", { p_post: post, p_opcao: opcao });
  if (error) {
    const chave = Object.keys(MENSAGENS).find((k) => error.message.includes(k));
    return { ok: false, erro: chave ? MENSAGENS[chave] : GENERICO };
  }
  const e = lerEnquete(data);
  return e ? { ok: true, enquete: e } : { ok: false, erro: GENERICO };
}

// Relê a enquete (usado quando ela encerra enquanto a pessoa está na tela, para mostrar o resultado).
export async function lerEnqueteDoPost(post: unknown): Promise<ResultadoEnquete> {
  if (typeof post !== "string" || !RE_UUID.test(post)) return { ok: false, erro: GENERICO };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("enquetes_dos_posts", { p_ids: [post] });
  const linha = (data ?? [])[0] as { enquete: unknown } | undefined;
  const e = !error && linha ? lerEnquete(linha.enquete) : null;
  return e ? { ok: true, enquete: e } : { ok: false, erro: GENERICO };
}
