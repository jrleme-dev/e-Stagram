"use server";

import { revalidatePath } from "next/cache";
import { IDS_FESTIVOS } from "@e-stagram/design-tokens/festivos.generated";
import { dataValida } from "@/lib/festivos";
import { exigirMembro } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/servidor";

// Administração > Temas. O banco decide (administrador com 2FA, limites, validação, auditoria); aqui só se confere o formato.
export type ResultadoTema = { ok: boolean; erro?: string };
const ROTA = "/admin/temas";
const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ehFesta = (v: unknown): v is string => typeof v === "string" && (IDS_FESTIVOS as readonly string[]).includes(v);

function mensagem(m: string): string {
  if (m.includes("inicio_no_passado")) return "A data de início não pode estar no passado.";
  if (m.includes("limite_extras")) return "Já existem 24 datas extras vigentes. Remova alguma antes de criar outra.";
  if (m.includes("limite_acoes")) return "Muitas ações em pouco tempo. Aguarde um minuto.";
  if (m.includes("dados_invalidos")) return "Dados inválidos: confira nome (até 40), saudação (até 60, sem < >), paleta e período (até 14 dias).";
  if (m.includes("nao_encontrado")) return "Essa data extra não existe mais. Atualize a página.";
  return "Não foi possível salvar agora. Tente de novo.";
}

export async function desligarDataPadrao(festa: unknown, ano: unknown, desligar: unknown): Promise<ResultadoTema> {
  await exigirMembro({ admin: true, proxima: ROTA });
  if (!ehFesta(festa) || typeof ano !== "number" || !Number.isInteger(ano) || typeof desligar !== "boolean") return { ok: false, erro: "Dados inválidos." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("admin_festivo_desligar", { p_festa: festa, p_ano: ano, p_desligar: desligar });
  if (error) return { ok: false, erro: mensagem(error.message) };
  revalidatePath(ROTA);
  return { ok: true };
}

export async function criarDataExtra(dados: unknown): Promise<ResultadoTema> {
  await exigirMembro({ admin: true, proxima: ROTA });
  const d = (dados && typeof dados === "object" ? dados : {}) as Record<string, unknown>;
  const nome = typeof d.nome === "string" ? d.nome : "";
  const saudacao = typeof d.saudacao === "string" ? d.saudacao : "";
  if (nome.length > 80 || saudacao.length > 120 || !ehFesta(d.paleta) || !dataValida(d.inicio) || !dataValida(d.fim)) return { ok: false, erro: "Dados inválidos." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("admin_festivo_extra_criar", { p_nome: nome, p_saudacao: saudacao || null, p_paleta: d.paleta, p_inicio: d.inicio, p_fim: d.fim });
  if (error) return { ok: false, erro: mensagem(error.message) };
  revalidatePath(ROTA);
  return { ok: true };
}

export async function removerDataExtra(id: unknown): Promise<ResultadoTema> {
  await exigirMembro({ admin: true, proxima: ROTA });
  if (typeof id !== "string" || !RE_UUID.test(id)) return { ok: false, erro: "Dados inválidos." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("admin_festivo_extra_remover", { p_id: id });
  if (error) return { ok: false, erro: mensagem(error.message) };
  revalidatePath(ROTA);
  return { ok: true };
}

