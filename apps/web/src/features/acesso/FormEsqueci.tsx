"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Banner, Button, Input } from "@/components/ui";
import { pedirRecuperacao } from "./acoes";
import type { EstadoForm } from "./estado";
import s from "./acesso.module.css";

export function FormEsqueci() {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(pedirRecuperacao, {});
  if (estado.enviado) {
    return (
      <>
        <Banner>Se este e-mail pertence a um membro, enviamos um link para criar a nova senha. Ele vale por pouco tempo; olhe também a caixa de spam.</Banner>
        <p className={s.esqueci}><Link href="/entrar">Voltar para entrar</Link></p>
      </>
    );
  }
  return (
    <form action={acao} className={s.form}>
      <Input label="E-mail" name="email" type="email" autoComplete="username" inputMode="email" required maxLength={254} defaultValue={estado.campos?.email} />
      {estado.erro ? <p className={s.erro} role="alert">{estado.erro}</p> : null}
      <Button type="submit" block loading={pendente}>Enviar link</Button>
      <p className={s.esqueci}><Link href="/entrar">Voltar para entrar</Link></p>
    </form>
  );
}
