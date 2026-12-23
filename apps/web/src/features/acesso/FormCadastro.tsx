"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Button, Input } from "@/components/ui";
import { cadastrar } from "./acoes";
import { CampoSenha } from "./CampoSenha";
import type { EstadoForm } from "./estado";
import s from "./acesso.module.css";

export function FormCadastro({ token, email, usuarioSugerido }: { token: string; email: string | null; usuarioSugerido?: string }) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(cadastrar, {});
  return (
    <form action={acao} className={s.form}>
      <input type="hidden" name="token" value={token} />
      {email ? (
        <Input label="E-mail do convite" value={email} readOnly autoComplete="username" hint="O convite vale só para este e-mail." />
      ) : (
        <>
          <Input label="Seu e-mail" name="email" type="email" inputMode="email" autoComplete="email" required maxLength={254} defaultValue={estado.campos?.email} hint="Enviaremos uma mensagem para confirmar este endereço. Confira com atenção: o link de convite só vale para um cadastro." />
          <Input label="Confirmar e-mail" name="email_confirmacao" type="email" inputMode="email" autoComplete="off" required maxLength={254} />
        </>
      )}
      <Input label="Nome" name="nome" autoComplete="name" required maxLength={60} defaultValue={estado.campos?.nome} />
      <Input
        label="@usuario"
        name="usuario"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        required
        minLength={3}
        maxLength={30}
        defaultValue={estado.campos?.usuario ?? usuarioSugerido}
        hint="3 a 30 caracteres: letras minúsculas, números, _ e ponto. Você pode trocar a cada 30 dias."
      />
      <CampoSenha novo dica="Pelo menos 8 caracteres." />
      <CampoSenha nome="confirmacao" label="Confirmar senha" novo />
      <label className={s.opcao}>
        <input type="checkbox" name="aceite" required />
        <span>
          Li e aceito o <Link href="/termos" target="_blank">termo de uso</Link> e o <Link href="/privacidade" target="_blank">aviso de privacidade</Link>.
        </span>
      </label>
      {estado.erro ? <p className={s.erro} role="alert">{estado.erro}</p> : null}
      <Button type="submit" block loading={pendente}>Criar conta</Button>
    </form>
  );
}
