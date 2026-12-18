// Troca de senha com o código liberado pelo admin (ticket 46). Pública de propósito (verify_jwt = false): quem chama
// ainda não consegue entrar. A prova de identidade é o código de 6 dígitos de uso único (30 min, 5 tentativas), conferido
// no banco; esta função só grava a senha no Auth depois disso. Resposta única para qualquer falha do código.
import { createClient } from "npm:@supabase/supabase-js@2";

const RE_USUARIO = /^[a-z0-9_.]{3,30}$/;
const RE_CODIGO = /^[0-9]{6}$/;
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const url = Deno.env.get("SUPABASE_URL");
  const chave = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !chave) return json({ message: "indisponivel" }, 500);

  let corpo: { usuario?: unknown; codigo?: unknown; senha?: unknown };
  try {
    const texto = await req.text();
    if (texto.length > 2000) return json({ message: "pedido_invalido" }, 400);
    corpo = JSON.parse(texto);
  } catch {
    return json({ message: "pedido_invalido" }, 400);
  }
  const usuario = typeof corpo.usuario === "string" ? corpo.usuario.trim().toLowerCase().replace(/^@/, "") : "";
  const codigo = typeof corpo.codigo === "string" ? corpo.codigo.replace(/\s/g, "") : "";
  const senha = typeof corpo.senha === "string" ? corpo.senha : "";
  if (!RE_USUARIO.test(usuario) || !RE_CODIGO.test(codigo)) return json({ message: "codigo_invalido" }, 400);
  if (senha.length < 8 || senha.length > 72) return json({ message: "senha_invalida" }, 400);

  const supabase = createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: id, error: erroCodigo } = await supabase.rpc("verificar_codigo_troca_senha", { p_usuario: usuario, p_codigo: codigo });
  if (erroCodigo) return json({ message: "indisponivel" }, 500);
  if (typeof id !== "string") return json({ message: "codigo_invalido" }, 400);

  const { error: erroSenha } = await supabase.auth.admin.updateUserById(id, { password: senha });
  if (erroSenha) {
    // Senha fraca (política do Auth) não gasta o código: a pessoa tenta outra senha.
    if (erroSenha.code === "weak_password" || erroSenha.status === 422) return json({ message: "senha_fraca" }, 422);
    return json({ message: "indisponivel" }, 500);
  }
  const { error: erroFim } = await supabase.rpc("concluir_troca_senha", { p_perfil: id });
  if (erroFim) return json({ message: "indisponivel" }, 500);
  return json({ ok: true });
});
