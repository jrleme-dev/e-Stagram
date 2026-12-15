import "server-only";
import { redirect } from "next/navigation";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export type PerfilSessao = {
  id: string;
  usuario: string;
  nome: string;
  papel: "membro" | "admin";
  status: "ativo" | "suspenso" | "desativado";
};

// Contexto do usuário logado, sempre confirmado no banco (o JWT sozinho não basta).
export async function exigirMembro(opcoes: { admin?: boolean; proxima?: string } = {}): Promise<PerfilSessao> {
  const supabase = await criarClienteServidor();
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims?.sub;
  if (!uid) redirect("/entrar");

  const { data: perfil } = await supabase
    .from("perfil")
    .select("id, usuario, nome, papel, status")
    .eq("id", uid)
    .maybeSingle();
  if (!perfil || perfil.status !== "ativo") {
    await supabase.auth.signOut();
    redirect("/entrar?motivo=indisponivel");
  }

  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  const sufixo = opcoes.proxima ? `?proxima=${encodeURIComponent(opcoes.proxima)}` : "";
  if (aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2") redirect(`/2fa${sufixo}`);
  if (perfil.papel === "admin" && aal?.currentLevel !== "aal2") redirect("/2fa/configurar");
  if (opcoes.admin && perfil.papel !== "admin") redirect("/");

  return perfil as PerfilSessao;
}
