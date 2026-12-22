import type { Metadata } from "next";
import { FormEsqueci } from "@/features/acesso/FormEsqueci";
import { FormPedirLiberacao } from "@/features/acesso/FormPedirLiberacao";
import s from "@/features/acesso/acesso.module.css";

export const metadata: Metadata = { title: "Esqueceu sua senha?" };

export default function EsqueciSenha() {
  return (
    <>
      <h1 className={s.tituloAuth}>Esqueceu sua senha?</h1>
      <p className={s.texto}>Peça ao administrador do e-Stagram para liberar a troca da sua senha. Ele vai te passar um código de 6 dígitos, válido por 30 minutos e de uso único. Com ele, informe seu @usuário e crie a senha nova. Ao salvar, você sai de todos os aparelhos e entra de novo.</p>
      <FormEsqueci />
      <FormPedirLiberacao />
    </>
  );
}
