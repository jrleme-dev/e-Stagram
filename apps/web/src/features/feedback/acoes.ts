"use server";

import { revalidatePath } from "next/cache";
import { ehUuid } from "@/features/interacoes/cursor";
import { exigirMembro } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { textoCampo } from "@/lib/validacao";
import { NOTA_MAX, ehStatusTicket, temControle, validarTicket, type EstadoTicket, type ResultadoTicket } from "./tipos";

// Server Actions são endpoints públicos: validam o formato aqui; permissão e limite são do banco.
function erroTicket(msg: string): string {
  if (msg.includes("limite_tickets")) return "Você já enviou bastante por agora. Tente de novo mais tarde ou aguarde a análise dos abertos.";
  if (msg.includes("texto_invalido")) return "Confira o título e a descrição (tamanho e caracteres).";
  if (msg.includes("ticket_nao_encontrado")) return "Ticket não encontrado.";
  if (msg.includes("sem_permissao")) return "Você não tem permissão para isso.";
  return "Não foi possível concluir agora. Tente de novo.";
}

export async function abrirTicket(tipo: unknown, titulo: unknown, descricao: unknown, pagina: unknown): Promise<ResultadoTicket> {
  await exigirMembro({ proxima: "/feed" });
  const v = validarTicket({ tipo, titulo, descricao, pagina });
  if (!v.ok) return v;
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("abrir_ticket", {
    p_tipo: v.dados.tipo, p_titulo: v.dados.titulo, p_descricao: v.dados.descricao, p_pagina: v.dados.pagina,
  });
  if (error) return { ok: false, erro: erroTicket(error.message) };
  revalidatePath("/sugestoes");
  return { ok: true };
}

export async function atualizarTicket(_: EstadoTicket, fd: FormData): Promise<EstadoTicket> {
  await exigirMembro({ admin: true, proxima: "/admin/tickets" });
  const id = textoCampo(fd, "id", 60);
  const status = textoCampo(fd, "status", 20);
  const nota = textoCampo(fd, "nota", NOTA_MAX + 50).trim();
  if (!ehUuid(id) || !ehStatusTicket(status)) return { erro: "Dados inválidos. Atualize a página." };
  if (Array.from(nota).length > NOTA_MAX || temControle(nota)) return { erro: `A nota pode ter até ${NOTA_MAX} caracteres.` };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("admin_atualizar_ticket", { p_id: id, p_status: status, p_nota: nota === "" ? undefined : nota });
  if (error) return { erro: erroTicket(error.message) };
  revalidatePath("/admin/tickets");
  return { ok: "Ticket atualizado." };
}
