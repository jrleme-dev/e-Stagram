import "server-only";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { lerAniversariante, lerData, type Aniversariante, type DataAniversario } from "./tipos";

type Cliente = Awaited<ReturnType<typeof criarClienteServidor>>;

/** Data de aniversário de uma pessoa, só se quem pergunta é ela mesma ou seguidor mútuo (o banco devolve vazio nos outros casos). */
export async function aniversarioDoPerfil(supabase: Cliente, perfilId: string): Promise<DataAniversario | null> {
  const { data, error } = await supabase.rpc("aniversario_do_perfil", { p_perfil: perfilId });
  if (error || !Array.isArray(data) || data.length === 0) return null;
  const l = data[0] as { mes?: unknown; dia?: unknown };
  return lerData(l.mes, l.dia);
}

/** Aniversariantes do mês visíveis a quem pede (ela mesma e mútuos), já em ordem de dia. */
export async function aniversariantesDoMes(ano: number, mes: number): Promise<Aniversariante[] | null> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("aniversariantes_do_mes", { p_ano: ano, p_mes: mes });
  if (error || !Array.isArray(data)) return null;
  return data.map(lerAniversariante).filter((a): a is Aniversariante => a !== null);
}
