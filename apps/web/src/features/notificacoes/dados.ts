import "server-only";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { grupoDeTempo, quandoAbsoluto, quandoRelativo } from "@/features/feed/tempo";
import { codificarTempo, decodificarTempo } from "@/features/interacoes/cursor";
import { emojiDaReacao, rotuloDaReacao } from "@/features/instants/tipos";
import { ehUuidTexto } from "@/features/agenda/tipos";
import { TAMANHO_NOTIFICACOES, type NotificacaoView, type PaginaNotificacoes } from "./tipos";

type Linha = {
  id: string;
  tipo: "seguidor" | "curtida" | "comentario" | "moderacao" | "instant" | "reacao_instant" | "mencao" | "resposta" | "agenda" | "evento" | "aniversario";
  qtd: number;
  criado_em: string;
  lida: boolean;
  ator_usuario: string | null;
  ator_nome: string | null;
  post_id: string | null;
  post_trecho: string | null;
  comentario_trecho: string | null;
  texto: string | null;
  agenda_id: string | null;
  evento_id?: string | null;
};

// Monta frase e destino no servidor: o cliente só recebe texto pronto (e escapado pelo React ao renderizar).
function montar(l: Linha, agora: Date): NotificacaoView {
  // Mostra nome e @usuário de quem agiu. Sem ator (conta apagada ou anonimizada), diz isso em vez de "Alguém".
  const nome = l.ator_nome ? (l.ator_usuario ? `${l.ator_nome} (@${l.ator_usuario})` : l.ator_nome) : "Uma conta removida";
  const base = { id: l.id, lida: l.lida, grupo: grupoDeTempo(l.criado_em, agora), quando: quandoRelativo(l.criado_em, agora), quandoAbsoluto: quandoAbsoluto(l.criado_em), ator: l.ator_nome ?? undefined };
  switch (l.tipo) {
    case "seguidor":
      return { ...base, frase: `${nome} começou a seguir você`, href: l.ator_usuario ? `/u/${l.ator_usuario}` : undefined };
    case "curtida":
      return {
        ...base,
        frase: l.qtd > 1 ? `${nome} e mais ${l.qtd - 1} ${l.qtd - 1 === 1 ? "pessoa" : "pessoas"} curtiram seu post` : `${nome} curtiu seu post`,
        trecho: l.post_trecho ?? undefined,
        href: l.post_id ? `/post/${l.post_id}` : undefined,
      };
    case "comentario":
      return { ...base, frase: `${nome} comentou no seu post`, trecho: l.comentario_trecho ?? undefined, href: l.post_id ? `/post/${l.post_id}#comentarios` : undefined };
    case "resposta":
      return { ...base, frase: `${nome} respondeu ao seu comentário`, trecho: l.comentario_trecho ?? undefined, href: l.post_id ? `/post/${l.post_id}#comentarios` : undefined };
    case "mencao":
      // Menção em comentário traz o trecho do comentário; em post, o do post.
      return l.comentario_trecho
        ? { ...base, frase: `${nome} marcou você em um comentário`, trecho: l.comentario_trecho, href: l.post_id ? `/post/${l.post_id}#comentarios` : undefined }
        : { ...base, frase: `${nome} marcou você em um post`, trecho: l.post_trecho ?? undefined, href: l.post_id ? `/post/${l.post_id}` : undefined };
    case "instant":
      return { ...base, frase: l.qtd > 1 ? `${nome} enviou ${l.qtd} Instants para você` : `${nome} enviou um Instant para você`, href: "/instants" };
    case "reacao_instant": {
      // O banco guarda só o código da reação; a frase é montada aqui (lista fixa, nada vindo do usuário).
      const emoji = emojiDaReacao(l.texto);
      return { ...base, frase: emoji ? `${nome} reagiu ao seu Instant: ${emoji} (${rotuloDaReacao(l.texto)})` : `${nome} reagiu ao seu Instant`, href: "/instants" };
    }
    case "agenda":
      // A frase vem pronta do banco (data ou título da edição, como texto); o destino só vale com um id de edição.
      return { ...base, frase: l.texto ?? "Nova edição da Agenda", href: l.agenda_id && ehUuidTexto(l.agenda_id) ? `/agenda/${l.agenda_id}` : "/agenda" };
    case "aniversario":
      // A frase vem pronta do banco ("Hoje é aniversário de …", só texto); o destino é o cartão do dia.
      return { ...base, frase: l.texto ?? "Hoje é aniversário de alguém que você segue", href: l.post_id ? `/post/${l.post_id}` : "/aniversarios" };
    case "evento":
      // Aviso de lembrete, mudança ou cancelamento: a frase vem pronta do banco; o destino só vale com um id de evento.
      return { ...base, frase: l.texto ?? "Aviso de evento", href: l.evento_id && ehUuidTexto(l.evento_id) ? `/eventos/${l.evento_id}` : "/eventos" };
    case "moderacao":
      // Com autor: é o pedido de troca de senha que chega ao administrador (a moderação enviada a quem teve conteúdo removido não tem autor).
      if (l.ator_usuario) return { ...base, frase: `${nome} pediu a liberação da troca de senha`, href: `/admin/membros?q=${encodeURIComponent(l.ator_usuario)}` };
      return { ...base, frase: l.texto ?? "Aviso da administração", href: l.post_id ? `/post/${l.post_id}` : undefined };
    default:
      return { ...base, frase: l.texto ?? "Aviso da administração", href: l.post_id ? `/post/${l.post_id}` : undefined };
  }
}

export async function buscarNotificacoes(cursorBruto?: unknown): Promise<PaginaNotificacoes> {
  const cursor = cursorBruto === undefined ? null : decodificarTempo(cursorBruto);
  if (cursorBruto !== undefined && !cursor) throw new Error("cursor_invalido");
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("listar_notificacoes", {
    p_cursor_em: cursor?.criadoEm,
    p_cursor_id: cursor?.id,
    p_limite: TAMANHO_NOTIFICACOES + 1,
  });
  if (error) throw new Error("falha_ao_carregar_notificacoes");
  const linhas = (data ?? []) as unknown as Linha[];
  const pagina = linhas.slice(0, TAMANHO_NOTIFICACOES);
  const agora = new Date();
  const ultimo = pagina[pagina.length - 1];
  return {
    itens: pagina.map((l) => montar(l, agora)),
    proximo: linhas.length > TAMANHO_NOTIFICACOES && ultimo ? codificarTempo({ criadoEm: ultimo.criado_em, id: ultimo.id }) : null,
  };
}

export async function contarNaoLidas(): Promise<number> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("notificacoes_nao_lidas");
  if (error || typeof data !== "number") return 0;
  return data;
}
