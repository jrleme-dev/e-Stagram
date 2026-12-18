import type { Metadata } from "next";
import { FormEsqueci } from "@/features/acesso/FormEsqueci";
import s from "@/features/acesso/acesso.module.css";

export const metadata: Metadata = { title: "Esqueceu sua senha?" };

export default function EsqueciSenha() {
  return (
    <>
      <h1 className={s.titulo}>Esqueceu sua senha?</h1>
      <p className={s.texto}>Informe o e-mail da sua conta. Enviaremos um código de 6 dígitos para confirmar que ela é sua e você criar uma senha nova.</p>
      <FormEsqueci />
    </>
  );
}
