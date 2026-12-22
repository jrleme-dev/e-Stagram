import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CancelarMfa } from "@/features/acesso/CancelarMfa";
import { FormConfigurarMfa } from "@/features/acesso/FormMfa";
import s from "@/features/acesso/acesso.module.css";
import { destinoSeguro } from "@/lib/rotas";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export const metadata: Metadata = { title: "Ativar verificação em duas etapas" };

export default async function Configurar({ searchParams }: PageProps<"/2fa/configurar">) {
  const { proxima: bruta } = await searchParams;
  const proxima = destinoSeguro(typeof bruta === "string" ? bruta : undefined);
  const supabase = await criarClienteServidor();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) redirect("/entrar");
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  // Já tem fator: se falta verificar, vai para a verificação; se já verificou, segue.
  if (aal?.nextLevel === "aal2") redirect(aal.currentLevel === "aal2" ? proxima : "/2fa");

  return (
    <>
      <h1 className={s.tituloAuth}>Ativar verificação em duas etapas</h1>
      <p className={s.texto}>
        Uma segunda etapa de segurança no login (obrigatória para administradores, opcional para membros). Use um aplicativo
        autenticador (Google Authenticator, Authy, 1Password…) para ler o QR code e confirme com o código de 6 dígitos.
      </p>
      <FormConfigurarMfa proxima={proxima} />
      <CancelarMfa voltarPara={proxima === "/" ? undefined : proxima} />
    </>
  );
}
