"use server";

import { redirect } from "next/navigation";
import { exigirMembro } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { processarImagem } from "./imagem";
import type { EstadoPublicar } from "./estado";

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const MAX_IMAGENS = 4;
const LIMITE_TEXTO = 280;
const LIMITE_ALT = 200;
const CONTROLE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

const MENSAGENS: Record<string, string> = {
  limite_posts: "Você atingiu o limite de publicações por hora. Tente de novo mais tarde.",
  post_vazio: "Escreva algo ou adicione uma imagem.",
  texto_invalido: "O texto tem caracteres não permitidos ou passa de 280 caracteres.",
  imagens_invalidas: "Não foi possível anexar as imagens. Remova e adicione de novo.",
  mencoes_excesso: "Marque no máximo 5 pessoas por publicação.",
  limite_mencoes: "Você atingiu o limite de 30 marcações por dia. Tente de novo mais tarde.",
  sem_permissao: "Sua conta não pode publicar agora.",
};
const ERRO_GENERICO = "Não foi possível publicar agora. Tente de novo em instantes.";

// O cliente só redimensiona para economizar banda; aqui tudo é revalidado e as imagens são reencodadas.
// A regra final (limites, dono, janela) é do banco; esta ação não decide permissão nem contador.
export async function publicar(_: EstadoPublicar, fd: FormData): Promise<EstadoPublicar> {
  const eu = await exigirMembro({ proxima: "/publicar" });

  const id = fd.get("id");
  if (typeof id !== "string" || !RE_UUID.test(id)) return { erro: ERRO_GENERICO };

  const textoBruto = fd.get("texto");
  const texto = typeof textoBruto === "string" ? textoBruto : "";
  if (Array.from(texto).length > LIMITE_TEXTO * 2 || CONTROLE.test(texto)) return { erro: MENSAGENS.texto_invalido, texto };
  if (Array.from(texto.trim()).length > LIMITE_TEXTO) return { erro: MENSAGENS.texto_invalido, texto };

  const arquivos: Array<{ arquivo: File; alt: string }> = [];
  for (let i = 0; i < MAX_IMAGENS; i++) {
    const a = fd.get(`imagem_${i}`);
    if (!(a instanceof File) || a.size === 0) continue;
    const altBruto = fd.get(`alt_${i}`);
    const alt = typeof altBruto === "string" ? altBruto.trim() : "";
    if (Array.from(alt).length > LIMITE_ALT || CONTROLE.test(alt)) return { erro: "O texto alternativo passa de 200 caracteres.", texto };
    arquivos.push({ arquivo: a, alt });
  }
  if ([...fd.keys()].some((k) => /^imagem_(\d+)$/.test(k) && Number(k.slice(7)) >= MAX_IMAGENS)) {
    return { erro: "No máximo 4 imagens por publicação.", texto };
  }
  if (texto.trim().length === 0 && arquivos.length === 0) return { erro: MENSAGENS.post_vazio, texto };

  const supabase = await criarClienteServidor();

  // Reenvio do mesmo formulário (clique duplo, rede lenta): se o post já existe, não repete nada.
  const { data: existente } = await supabase.from("post").select("id").eq("id", id).maybeSingle();
  if (existente) redirect("/feed");

  // Reencode no servidor. Nomes de arquivo são gerados aqui; o nome enviado pelo cliente nunca é usado.
  const prontas: Array<{ dados: Buffer; largura: number; altura: number; alt: string }> = [];
  for (const [i, { arquivo, alt }] of arquivos.entries()) {
    const p = await processarImagem(Buffer.from(await arquivo.arrayBuffer()));
    if (!p) return { erro: `A imagem ${i + 1} não é válida. Use JPEG, PNG ou WebP de até 2 MB.`, texto };
    prontas.push({ ...p, alt });
  }

  const enviados: string[] = [];
  const limpar = async () => {
    if (enviados.length > 0) await supabase.storage.from("posts").remove(enviados);
  };

  for (const [i, p] of prontas.entries()) {
    const caminho = `${eu.id}/${id}/${i}.webp`;
    const { error } = await supabase.storage.from("posts").upload(caminho, p.dados, { contentType: "image/webp", upsert: false });
    if (error) {
      await limpar();
      return { erro: "Não foi possível enviar as imagens. Tente de novo.", texto };
    }
    enviados.push(caminho);
  }

  const { error } = await supabase.rpc("publicar_post", {
    p_id: id,
    p_texto: texto,
    p_imagens: prontas.map((p, i) => ({ path: enviados[i], largura: p.largura, altura: p.altura, alt: p.alt || null })),
  });
  if (error) {
    await limpar();
    const chave = Object.keys(MENSAGENS).find((k) => error.message.includes(k));
    return { erro: chave ? MENSAGENS[chave] : ERRO_GENERICO, texto };
  }

  redirect("/feed");
}
