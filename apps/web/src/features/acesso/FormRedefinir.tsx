"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui";
import { redefinirSenha } from "./acoes";
import { CampoCodigo } from "./CampoCodigo";
import { CampoSenha } from "./CampoSenha";
import type { EstadoForm } from "./estado";
import s from "./acesso.module.css";

export function FormRedefinir({ token }: { token: string }) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(redefinirSenha, {});
  return (
    <form action={acao} className={s.form}>
      <input type="hidden" name="token" value={token} />
      <CampoSenha nome="senha" label="Nova senha" novo dica="Mínimo de 8 caracteres." />
      <CampoSenha nome="confirmacao" label="Confirme a nova senha" novo />
      {estado.pedeCodigo ? <CampoCodigo /> : null}
      {estado.erro ? <p className={s.erro} role="alert">{estado.erro}</p> : null}
      <Button type="submit" block loading={pendente}>Salvar nova senha</Button>
    </form>
  );
}
