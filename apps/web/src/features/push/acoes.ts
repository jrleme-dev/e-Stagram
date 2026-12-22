"use server";

import { headers } from "next/headers";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { dadosAssinaturaValidos, endpointPermitido, preferenciasValidas, type EstadoPush, type PreferenciasPush } from "./validacao";

// Server Actions são endpoints públicos: validam formato aqui; quem decide permissão, limite e dono é o banco (RPC).
// Erros viram frases/códigos fixos, nunca a mensagem interna.
export type Resultado<T = object> = ({ ok: true } & T) | { ok: false; motivo: "preparando" | "limite" | "invalido" | "indisponivel" };

export async function obterChavePublica(): Promise<Resultado<{ chave: string }>> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("push_chave_publica");
  if (error) return { ok: false, motivo: "indisponivel" };
  // Primeira vez no ambiente: o banco manda gerar as chaves e a chave aparece em instantes.
  if (typeof data !== "string" || data.length < 80) return { ok: false, motivo: "preparando" };
  return { ok: true, chave: data };
}

export async function registrarAssinatura(dados: unknown): Promise<Resultado> {
  if (!dadosAssinaturaValidos(dados)) return { ok: false, motivo: "invalido" };
  const agente = ((await headers()).get("user-agent") ?? "").slice(0, 120);
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("push_registrar", { p_endpoint: dados.endpoint, p_p256dh: dados.p256dh, p_auth: dados.auth, p_agente: agente });
  if (error) return { ok: false, motivo: error.message.includes("limite_acoes") ? "limite" : error.message.includes("assinatura_invalida") ? "invalido" : "indisponivel" };
  return { ok: true };
}

export async function removerAssinatura(endpoint: unknown): Promise<Resultado> {
  if (!endpointPermitido(endpoint)) return { ok: false, motivo: "invalido" };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("push_remover", { p_endpoint: endpoint });
  return error ? { ok: false, motivo: "indisponivel" } : { ok: true };
}

export async function obterEstadoPush(endpoint: unknown): Promise<Resultado<{ estado: EstadoPush }>> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("push_estado", { p_endpoint: endpointPermitido(endpoint) ? endpoint : undefined });
  if (error || typeof data !== "object" || data === null) return { ok: false, motivo: "indisponivel" };
  const d = data as Record<string, unknown>;
  return {
    ok: true,
    estado: {
      nesteAparelho: d.neste_aparelho === true,
      aparelhos: typeof d.aparelhos === "number" ? d.aparelhos : 0,
      seguidor: d.seguidor !== false,
      curtida: d.curtida !== false,
      comentario: d.comentario !== false,
      instant: d.instant !== false,
      mencao: d.mencao !== false,
      mensagem: d.mensagem !== false,
      evento: d.evento !== false,
    },
  };
}

export async function salvarPreferenciasPush(prefs: unknown): Promise<Resultado<{ preferencias: PreferenciasPush }>> {
  if (!preferenciasValidas(prefs)) return { ok: false, motivo: "invalido" };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("push_definir_preferencias", {
    p_seguidor: prefs.seguidor, p_curtida: prefs.curtida, p_comentario: prefs.comentario, p_instant: prefs.instant, p_mencao: prefs.mencao, p_mensagem: prefs.mensagem, p_evento: prefs.evento,
  });
  if (error) return { ok: false, motivo: error.message.includes("limite_acoes") ? "limite" : "indisponivel" };
  return { ok: true, preferencias: prefs };
}
