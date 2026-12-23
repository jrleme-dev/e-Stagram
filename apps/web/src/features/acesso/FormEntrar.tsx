"use client";

import { useActionState, useRef, useState, type FormEvent } from "react";
import { Button, Spinner, IconAlert, IconArrowRight, IconMail, IconUsers } from "@/components/ui";
import { entrar } from "./acoes";
import { CampoAuth } from "./CampoAuth";
import { CampoSenha } from "./CampoSenha";
import { EnfeiteBotao } from "@/features/festivos/EnfeiteBotao";
import { identificadorDeLogin } from "@/lib/validacao";
import type { EstadoForm } from "./estado";
import s from "./acesso.module.css";

// Validação de conforto no cliente (campo vazio, formato do e-mail ou @usuário); a decisão de entrar é só do servidor.
// Nenhuma regra de tamanho mínimo de senha aqui: respeita a política das contas existentes.
export function FormEntrar({ proxima }: { proxima?: string }) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(entrar, {});
  const [erroEmail, setErroEmail] = useState<string>();
  const [erroSenha, setErroSenha] = useState<string>();
  const formulario = useRef<HTMLFormElement>(null);

  function validar(e: FormEvent<HTMLFormElement>) {
    const dados = new FormData(e.currentTarget);
    const digitado = String(dados.get("identificador") ?? "").trim();
    const senha = String(dados.get("senha") ?? "");
    const ee = !digitado ? "Informe seu e-mail ou @usuário." : !identificadorDeLogin(digitado) ? "Informe um e-mail ou @usuário válido." : undefined;
    const es = !senha ? "Informe sua senha." : undefined;
    setErroEmail(ee);
    setErroSenha(es);
    if (ee || es) {
      e.preventDefault();
      formulario.current?.querySelector<HTMLInputElement>(ee ? 'input[name="identificador"]' : 'input[name="senha"]')?.focus();
    }
  }

  return (
    <form ref={formulario} action={acao} onSubmit={validar} className={s.form} noValidate aria-busy={pendente || undefined}>
      <input type="hidden" name="proxima" value={proxima ?? ""} />
      {estado.erro ? <p className={s.mensagemForm} role="alert"><IconAlert size={20} /><span>{estado.erro}</span></p> : null}
      <CampoAuth
        rotulo="E-mail ou @usuário"
        icone={<IconMail size={20} />}
        name="identificador"
        type="text"
        autoComplete="username"
        inputMode="email"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        placeholder="voce@exemplo.com ou @usuario"
        maxLength={254}
        defaultValue={estado.campos?.identificador}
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
