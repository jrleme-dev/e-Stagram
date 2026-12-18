import type { Metadata } from "next";
import Link from "next/link";
import { Banner } from "@/components/ui";
import { FormRedefinir } from "@/features/acesso/FormRedefinir";
import s from "@/features/acesso/acesso.module.css";
import { haSessaoDeRecuperacao } from "@/lib/recuperacao";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { tokenRecuperacaoValido } from "@/lib/validacao";

// Sem índice e sem referrer: a URL pode carregar o token de uso único do e-mail (link antigo).
export const metadata: Metadata = { title: "Redefinir senha", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function RedefinirSenha({ searchParams }: PageProps<"/redefinir-senha">) {
  const sp = await searchParams;
  const token = typeof sp.token_hash === "string" ? sp.token_hash : "";
  const comLink = tokenRecuperacaoValido(token) && sp.type === "recovery";
  // Sem link: vale a sessão aberta ao confirmar o código de 6 dígitos (15 minutos). O link é verificado e gasto no envio.
  let comCodigo = false;
  if (!comLink) {
    comCodigo = await haSessaoDeRecuperacao(await criarClienteServidor());
  }
  if (!comLink && !comCodigo) {
    return (
      <>
        <h1 className={s.titulo}>Confirmação necessária</h1>
        <Banner tom="warning">Para criar uma senha nova, confirme antes o código enviado ao seu e-mail (ou o link, se for o caso). Esta confirmação vale por 15 minutos.</Banner>
        <p className={s.esqueci}><Link href="/esqueci-senha">Esqueceu sua senha?</Link></p>
      </>
    );
  }
  return (
    <>
      <h1 className={s.titulo}>Criar nova senha</h1>
      <p className={s.texto}>Escolha uma senha nova para entrar no e-Stagram. Ao salvar, você sai de todos os aparelhos e volta para a tela de entrada.</p>
      <FormRedefinir token={comLink ? token : ""} />
    </>
  );
}
