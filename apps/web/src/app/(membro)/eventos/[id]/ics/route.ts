import { NextResponse } from "next/server";
import { obterEvento } from "@/features/eventos/dados";
import { gerarIcs } from "@/features/eventos/ics";
import { situacao } from "@/features/eventos/tipos";
import { criarClienteServidor } from "@/lib/supabase/servidor";

// Calendário pessoal (.ics). Só membro ativo (a função do banco confere); evento cancelado ou encerrado não gera arquivo.
export async function GET(_req: Request, ctx: RouteContext<"/eventos/[id]/ics">) {
  const { id } = await ctx.params;
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return new NextResponse(null, { status: 401, headers: { "Cache-Control": "private, no-store" } });
  const evento = await obterEvento(id).catch(() => null);
  const agora = new Date();
  if (!evento || ["cancelado", "encerrado"].includes(situacao(evento, agora))) {
    return new NextResponse(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  }
  return new NextResponse(gerarIcs(evento, agora), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="evento-${evento.id.slice(0, 8)}.ics"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
