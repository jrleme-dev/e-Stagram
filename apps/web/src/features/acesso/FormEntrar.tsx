"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button, Input } from "@/components/ui";
import { entrar } from "./acoes";
import { CampoSenha } from "./CampoSenha";
import type { EstadoForm } from "./estado";
import s from "./acesso.module.css";

export function FormEntrar({ proxima }: { proxima?: string }) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(entrar, {});
  return (
    <form action={acao} className={s.form} noValidate={false}>
      <input type="hidden" name="proxima" value={proxima ?? ""} />
      <Input label="E-mail" name="email" type="email" autoComplete="username" inputMode="email" required maxLength={254} defaultValue={estado.campos?.email} />
      <CampoSenha />
      {estado.erro ? <p className={s.erro} role="alert">{estado.erro}</p> : null}
      <Button type="submit" block loading={pendente}>Entrar</Button>
      <p className={s.esqueci}><Link href="/esqueci-senha">Esqueceu sua senha?</Link></p>
    </form>
  );
}
