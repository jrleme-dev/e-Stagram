"use client";

import { useActionState, useRef, useState, type FormEvent } from "react";
import { Button, Spinner, IconAlert, IconArrowRight, IconMail, IconUsers } from "@/components/ui";
import { entrar } from "./acoes";
import { CampoAuth } from "./CampoAuth";
import { CampoSenha } from "./CampoSenha";
import { EnfeiteBotao } from "@/features/festivos/EnfeiteBotao";
import type { EstadoForm } from "./estado";
import s from "./acesso.module.css";

const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Validação de conforto no cliente (campo vazio, formato do e-mail); a decisão de entrar é só do servidor.
// Nenhuma regra de tamanho mínimo de senha aqui: respeita a política das contas existentes.
export function FormEntrar({ proxima }: { proxima?: string }) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(entrar, {});
  const [erroEmail, setErroEmail] = useState<string>();
  const [erroSenha, setErroSenha] = useState<string>();
  const formulario = useRef<HTMLFormElement>(null);

  function validar(e: FormEvent<HTMLFormElement>) {
    const dados = new FormData(e.currentTarget);
    const email = String(dados.get("email") ?? "").trim();
    const senha = String(dados.get("senha") ?? "");
    const ee = !email ? "Informe seu e-mail." : !RE_EMAIL.test(email) ? "Informe um e-mail válido." : undefined;
    const es = !senha ? "Informe sua senha." : undefined;
    setErroEmail(ee);
    setErroSenha(es);
    if (ee || es) {
      e.preventDefault();
      formulario.current?.querySelector<HTMLInputElement>(ee ? 'input[name="email"]' : 'input[name="senha"]')?.focus();
    }
  }

  return (
    <form ref={formulario} action={acao} onSubmit={validar} className={s.form} noValidate aria-busy={pendente || undefined}>
      <input type="hidden" name="proxima" value={proxima ?? ""} />
      {estado.erro ? <p className={s.mensagemForm} role="alert"><IconAlert size={20} /><span>{estado.erro}</span></p> : null}
      <CampoAuth
        rotulo="E-mail"
        icone={<IconMail size={20} />}
        name="email"
        type="email"
        autoComplete="username"
        inputMode="email"
        autoCapitalize="none"
        spellCheck={false}
        placeholder="voce@exemplo.com"
        maxLength={254}
        defaultValue={estado.campos?.email}
        erro={erroEmail}
        onChange={() => erroEmail && setErroEmail(undefined)}
      />
      <CampoSenha esqueceu erro={erroSenha} />
      <Button type="submit" className={s.botaoAuth} block disabled={pendente}>
        {pendente ? <><Spinner /><span>Processando…</span></> : <><span>Entrar</span><IconArrowRight size={20} /><EnfeiteBotao /></>}
      </Button>
      <p className={s.avisoAuth}><IconUsers size={20} /><span>Acesso exclusivo para convidados.</span></p>
    </form>
  );
}
