import type { Metadata } from "next";
import { Banner } from "@/components/ui";
import { FormCadastro } from "@/features/acesso/FormCadastro";
import s from "@/features/acesso/acesso.module.css";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export const metadata: Metadata = { title: "Convite", robots: { index: false, follow: false } };

export default async function Convite({ params }: PageProps<"/convite/[token]">) {
  const { token } = await params;
  const supabase = await criarClienteServidor();
  const { data: pre } = await supabase.rpc("pre_cadastro", { p_token: token.slice(0, 120) });

  // Convite inexistente, expirado, usado ou revogado: mesma mensagem neutra (não revela o motivo nem e-mails).
  if (!pre?.valido) {
    return (
      <>
        <h1 className={s.tituloAuth}>Convite indisponível</h1>
        <Banner tom="warning">Este convite não é válido ou expirou. Peça um novo convite ao operador do e-Stagram.</Banner>
      </>
    );
  }
  return (
    <>
      <h1 className={s.tituloAuth}>Criar conta</h1>
      <p className={s.texto}>Você foi convidado para o e-Stagram, uma rede fechada. Complete seu cadastro.</p>
      <FormCadastro token={token} email={typeof pre.email === "string" ? pre.email : null} usuarioSugerido={pre.usuario_reservado ?? undefined} />
    </>
  );
}
