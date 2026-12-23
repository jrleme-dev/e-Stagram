import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Banner } from "@/components/ui";
import { LimparOffline } from "@/features/offline/LimparOffline";
import { FormEntrar } from "@/features/acesso/FormEntrar";
import s from "@/features/acesso/acesso.module.css";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { destinoSeguro } from "@/lib/rotas";

export const metadata: Metadata = { title: "Entrar" };

export default async function Entrar({ searchParams }: PageProps<"/entrar">) {
  const sp = await searchParams;
  const um = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  if (data?.claims?.sub && !um(sp.motivo)) redirect("/");

  return (
    <>
      <LimparOffline />
      <h1 className={s.tituloAuth}>Bem-vindo de volta!</h1>
      <p className={s.introAuth}>Entre com seu e-mail ou @usuário e a senha para continuar.</p>
      {um(sp.criada) ? (
        <Banner>
          {um(sp.confirmar)
            ? "Conta criada. Aguardando validação do e-mail: confirme o endereço pela mensagem que enviamos e depois entre."
            : "Conta criada. Entre com seu e-mail ou @usuário e a senha."}
        </Banner>
      ) : null}
      {um(sp.senha_alterada) ? <Banner>Senha alterada. Entre com a senha nova.</Banner> : null}
      {um(sp.excluida) ? <Banner>Sua conta foi excluída por completo. Obrigado por ter participado.</Banner> : null}
      {um(sp.motivo) === "indisponivel" ? (
        <Banner tom="warning">Esta conta não está disponível. Fale com o operador do e-Stagram.</Banner>
      ) : null}
      <FormEntrar proxima={um(sp.proxima) ? destinoSeguro(um(sp.proxima)) : undefined} />
    </>
  );
}
