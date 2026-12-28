import { criarClienteServidor } from "@/lib/supabase/servidor";
import { ehUuidTexto } from "@/features/agenda/tipos";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "same-origin" };
const ausente = () => new Response(null, { status: 404, headers });

export async function GET(_request: Request, ctx: RouteContext<"/agenda-fotos/[edicao]/[foto]">) {
  const { edicao, foto } = await ctx.params;
  if (!ehUuidTexto(edicao) || !ehUuidTexto(foto)) return ausente();
  const cliente = await criarClienteServidor();
  const { data, error } = await cliente.rpc("agenda_ler_foto", { p_edicao: edicao, p_foto: foto });
  if (error || typeof data !== "string") return ausente();
  return new Response(new Uint8Array(Buffer.from(data, "base64")), {
    headers: { ...headers, "Content-Type": "image/webp" },
  });
}
