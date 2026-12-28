"use server";

import { redirect } from "next/navigation";
import { exigirMembro } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { ehGif, processarGif, processarImagem } from "./imagem";
import { duracaoValida, validarOpcoes, OPCOES_MAX } from "@/features/enquetes/tipos";
import { MENSAGENS_TEMA, idTemaOuNulo } from "@/features/temas/catalogo";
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
  limite_todos: "Você já usou o @todos 3 vezes nas últimas 24 horas. Tente de novo mais tarde.",
  sem_permissao: "Sua conta não pode publicar agora.",
  enquete_invalida: "Confira a enquete: de 2 a 4 opções diferentes, de até 40 caracteres cada.",
  ...MENSAGENS_TEMA,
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

  // Tema (ticket 68): opcional, só da lista fixa; o teto de aplicações e a regra final são do banco.
  const temaBruto = fd.get("tema");
  let tema: string | null = null;
  if (typeof temaBruto === "string" && temaBruto.trim() !== "") {
    tema = idTemaOuNulo(temaBruto);
    if (!tema) return { erro: MENSAGENS.tema_invalido, texto };
  }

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

  // Enquete: só texto (a pergunta) mais as opções; o banco cria o post e a enquete juntos ou nada.
  const duracaoBruta = fd.get("enquete_duracao");
  if (duracaoBruta !== null) {
    const duracao = typeof duracaoBruta === "string" ? Number(duracaoBruta) : NaN;
    if (!Number.isInteger(duracao) || !duracaoValida(duracao)) return { erro: MENSAGENS.enquete_invalida, texto };
    if (arquivos.length > 0) return { erro: "Uma enquete não leva imagens.", texto };
    if (tema) return { erro: MENSAGENS.tema_indisponivel, texto };
    if (texto.trim().length === 0) return { erro: "Escreva a pergunta da enquete.", texto };
    const brutas: string[] = [];
    for (let i = 0; i < OPCOES_MAX; i++) {
      const o = fd.get(`enquete_${i}`);
      brutas.push(typeof o === "string" ? o : "");
    }
    const v = validarOpcoes(brutas);
    if (!v.ok) return { erro: v.erro, texto };
    const supa = await criarClienteServidor();
    const { data: ja } = await supa.from("post").select("id").eq("id", id).maybeSingle();
    if (ja) redirect("/feed");
    const { error: erroEnquete } = await supa.rpc("publicar_post_com_enquete", {
      p_id: id, p_texto: texto, p_opcoes: v.opcoes, p_duracao_min: duracao,
    });
    if (erroEnquete) {
      const chave = Object.keys(MENSAGENS).find((k) => erroEnquete.message.includes(k));
      return { erro: chave ? MENSAGENS[chave] : ERRO_GENERICO, texto };
    }
    redirect("/feed");
  }

  const supabase = await criarClienteServidor();

  // Reenvio do mesmo formulário (clique duplo, rede lenta): se o post já existe, não repete nada.
  const { data: existente } = await supabase.from("post").select("id").eq("id", id).maybeSingle();
  if (existente) redirect("/feed");

  // Reencode no servidor. Nomes de arquivo são gerados aqui; o nome enviado pelo cliente nunca é usado.
  // GIF animado (ticket 64): decidido pelos bytes. Um GIF vai sozinho no post (não mistura com outras imagens) e é regravado como WebP animado.
  const prontas: Array<{ dados: Buffer; largura: number; altura: number; alt: string }> = [];
  const lidas = await Promise.all(arquivos.map(async ({ arquivo }) => Buffer.from(await arquivo.arrayBuffer())));
  if (lidas.some(ehGif) && lidas.length > 1) return { erro: "Um GIF vai sozinho: remova as outras imagens ou publique o GIF à parte.", texto };
  for (const [i, { alt }] of arquivos.entries()) {
    const gif = ehGif(lidas[i]);
    const p = gif ? await processarGif(lidas[i]) : await processarImagem(lidas[i]);
    if (!p) {
      return { erro: gif ? "Não foi possível usar esse GIF. Use um GIF de até 3 MB e 120 quadros." : `A imagem ${i + 1} não é válida. Use JPEG, PNG ou WebP de até 2 MB.`, texto };
    }
    prontas.push({ dados: p.dados, largura: p.largura, altura: p.altura, alt });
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
    ...(tema ? { p_tema: tema } : {}),
  });
  if (error) {
    await limpar();
    const chave = Object.keys(MENSAGENS).find((k) => error.message.includes(k));
    return { erro: chave ? MENSAGENS[chave] : ERRO_GENERICO, texto };
  }

  redirect("/feed");
}
