"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button, Input } from "@/components/ui";
import { pedirRecuperacao, validarCodigoRecuperacao } from "./acoes";
import { CampoCodigo } from "./CampoCodigo";
import type { EstadoForm } from "./estado";
import s from "./acesso.module.css";

// Duas etapas na mesma tela: e-mail e, depois, o código de 6 dígitos enviado a ele. A tela de nova senha só abre
// depois do código confirmado.
export function FormEsqueci() {
  const [pedido, pedir, pedindo] = useActionState<EstadoForm, FormData>(pedirRecuperacao, {});
  const [conferencia, conferir, conferindo] = useActionState<EstadoForm, FormData>(validarCodigoRecuperacao, {});
  const email = conferencia.campos?.email ?? pedido.campos?.email ?? "";

  if (pedido.enviado) {
    return (
      <form action={conferir} className={s.form}>
        <input type="hidden" name="email" value={email} />
        <p className={s.texto}>Se este e-mail pertence a um membro, enviamos um código de 6 dígitos. Ele vale por pouco tempo; olhe também a caixa de spam.</p>
        <CampoCodigo />
        {conferencia.erro ? <p className={s.erro} role="alert">{conferencia.erro}</p> : null}
        <Button type="submit" block loading={conferindo}>Confirmar código</Button>
        <p className={s.esqueci}><Link href="/esqueci-senha" prefetch={false}>Pedir outro código</Link></p>
        <p className={s.esqueci}><Link href="/entrar">Voltar para entrar</Link></p>
      </form>
    );
  }
  return (
    <form action={pedir} className={s.form}>
      <Input label="E-mail" name="email" type="email" autoComplete="username" inputMode="email" required maxLength={254} defaultValue={pedido.campos?.email} />
      {pedido.erro ? <p className={s.erro} role="alert">{pedido.erro}</p> : null}
      <Button type="submit" block loading={pedindo}>Enviar código</Button>
      <p className={s.esqueci}><Link href="/entrar">Voltar para entrar</Link></p>
    </form>
  );
}
