import { NextResponse } from "next/server";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { normalizarUsuario, usuarioValido } from "@/lib/validacao";

// Foto de perfil: o balde é privado, então esta rota (só para quem está logado) confere o @usuario, pede ao banco o
// caminho da foto e manda o navegador para uma URL assinada curta. Sem foto, devolve um GIF transparente de 1 px:
// a tela mostra as iniciais por baixo e não gera erro de carregamento.
const GIF_VAZIO = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");
const CACHE = "private, max-age=60";

function semFoto() {
  // Cache bem curto: quem acabou de pôr uma foto não deve ficar vendo o GIF vazio.
  return new NextResponse(GIF_VAZIO, { headers: { "Content-Type": "image/gif", "Cache-Control": "private, max-age=5", "X-Content-Type-Options": "nosniff" } });
}

export async function GET(_req: Request, ctx: RouteContext<"/avatar/[usuario]">) {
  const { usuario: bruto } = await ctx.params;
  const usuario = normalizarUsuario(decodeURIComponent(bruto));
  if (!usuarioValido(usuario)) return semFoto();

  const supabase = await criarClienteServidor();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return new NextResponse(null, { status: 401, headers: { "Cache-Control": "private, no-store" } });

  // A RLS esconde perfis suspensos ou desativados (e a foto só é legível no Storage enquanto o perfil está ativo).
  const { data: perfil } = await supabase.from("perfil").select("avatar_path").eq("usuario", usuario).maybeSingle();
  if (!perfil?.avatar_path) return semFoto();
  const { data: assinada } = await supabase.storage.from("avatares").createSignedUrl(perfil.avatar_path, 300);
  if (!assinada?.signedUrl) return semFoto();
  return NextResponse.redirect(assinada.signedUrl, { status: 302, headers: { "Cache-Control": CACHE } });
}
