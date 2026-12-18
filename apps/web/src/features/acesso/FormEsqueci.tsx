"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button, Input } from "@/components/ui";
import { redefinirComCodigo } from "./acoes";
import { CampoCodigo } from "./CampoCodigo";
import { CampoSenha } from "./CampoSenha";
import type { EstadoForm } from "./estado";
import s from "./acesso.module.css";

// Sem e-mail: o administrador libera um código de 6 dígitos de uso único (vale 30 minutos) e passa ao membro.
export function FormEsqueci() {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(redefinirComCodigo, {});
  return (
    <form action={acao} className={s.form}>
      <Input label="Seu @usuário" name="usuario" autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={31} defaultValue={estado.campos?.usuario} />
      <div>
        <p className={s.texto}>Código de 6 dígitos que o administrador passou para você:</p>
        <CampoCodigo />
      </div>
      <CampoSenha nome="senha" label="Nova senha" novo dica="De 8 a 72 caracteres." />
      <CampoSenha nome="confirmacao" label="Repita a nova senha" novo />
      {estado.erro ? <p className={s.erro} role="alert">{estado.erro}</p> : null}
      <Button type="submit" block loading={pendente}>Alterar senha</Button>
      <p className={s.esqueci}><Link href="/entrar">Voltar para entrar</Link></p>
    </form>
  );
}
