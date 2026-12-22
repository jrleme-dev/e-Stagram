import type { Metadata } from "next";
import { Banner } from "@/components/ui";
import { FormRedefinir } from "@/features/acesso/FormRedefinir";
import s from "@/features/acesso/acesso.module.css";
import { tokenRecuperacaoValido } from "@/lib/validacao";

// Sem índice e sem referrer: a URL carrega o token de uso único do e-mail.
export const metadata: Metadata = { title: "Redefinir senha", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function RedefinirSenha({ searchParams }: PageProps<"/redefinir-senha">) {
  const sp = await searchParams;
  const token = typeof sp.token_hash === "string" ? sp.token_hash : "";
  // A página só exibe o formulário. O token é verificado e gasto no envio (ação), não aqui.
  if (!tokenRecuperacaoValido(token) || sp.type !== "recovery") {
    return (
      <>
        <h1 className={s.tituloAuth}>Link indisponível</h1>
        <Banner tom="warning">Este link não é válido ou expirou. Na tela de entrada, toque em &quot;Esqueceu sua senha?&quot; para receber outro.</Banner>
      </>
    );
  }
  return (
    <>
      <h1 className={s.tituloAuth}>Criar nova senha</h1>
      <p className={s.texto}>Escolha uma senha nova para entrar no e-Stagram. Ao salvar, você sai de todos os aparelhos.</p>
      <FormRedefinir token={token} />
    </>
  );
}
