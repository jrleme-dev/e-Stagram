import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FormVerificarMfa } from "@/features/acesso/FormMfa";
import s from "@/features/acesso/acesso.module.css";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { destinoSeguro } from "@/lib/rotas";

export const metadata: Metadata = { title: "Verificação em duas etapas" };

export default async function Verificar({ searchParams }: PageProps<"/2fa">) {
  const sp = await searchParams;
  const supabase = await criarClienteServidor();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) redirect("/entrar");
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel === "aal2" || aal?.nextLevel !== "aal2") redirect("/");
  const proxima = typeof sp.proxima === "string" ? destinoSeguro(sp.proxima) : undefined;

  return (
    <>
      <h1 className={s.titulo}>Verificação em duas etapas</h1>
      <p className={s.texto}>Digite o código de 6 dígitos do seu aplicativo autenticador.</p>
      <FormVerificarMfa proxima={proxima} />
    </>
  );
}
