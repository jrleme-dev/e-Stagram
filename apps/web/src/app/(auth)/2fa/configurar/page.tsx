import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FormConfigurarMfa } from "@/features/acesso/FormMfa";
import s from "@/features/acesso/acesso.module.css";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export const metadata: Metadata = { title: "Ativar verificação em duas etapas" };

export default async function Configurar() {
  const supabase = await criarClienteServidor();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) redirect("/entrar");
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  // Já tem fator: se falta verificar, vai para a verificação; se já verificou, segue.
  if (aal?.nextLevel === "aal2") redirect(aal.currentLevel === "aal2" ? "/" : "/2fa");

  return (
    <>
      <h1 className={s.titulo}>Ativar verificação em duas etapas</h1>
      <p className={s.texto}>
        Contas de administrador exigem verificação em duas etapas. Use um aplicativo autenticador (Google Authenticator, Authy, 1Password…)
        para ler o QR code e confirme com o código de 6 dígitos.
      </p>
      <FormConfigurarMfa />
    </>
  );
}
