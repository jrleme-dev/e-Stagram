"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button, Input } from "@/components/ui";
import { desativarMfa } from "./configuracoes";
import type { EstadoConfig } from "./config-tipos";
import s from "./config.module.css";

// Verificação em duas etapas: opcional para membros. Ativar leva ao fluxo de QR code (volta para cá); desligar pede um
// código novo do aplicativo. Administradores não desligam (o banco já exige 2FA nas funções de admin).
export function SecaoMfa({ ativa, admin }: { ativa: boolean; admin: boolean }) {
  const [estado, acao, pendente] = useActionState<EstadoConfig, FormData>(desativarMfa, {});
  const ligada = ativa && !estado.ok;
  return (
    <div className={s.form}>
      <p role="status">
        Situação: <strong>{ligada ? "ligada" : "desligada"}</strong>
        {admin ? " (obrigatória para administradores)" : ""}
      </p>
      <p className={s.dica}>Com a verificação ligada, além da senha você digita um código de 6 dígitos de um aplicativo autenticador. Sem recuperação por e-mail: guarde o aparelho com o aplicativo.</p>
      {!ligada ? (
        <div><Link href="/2fa/configurar?proxima=%2Fconfiguracoes" className={s.linkBotao}>Ligar verificação em duas etapas</Link></div>
      ) : admin ? null : (
        <form action={acao} className={s.form}>
          <Input label="Código do aplicativo para desligar" name="codigo" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]*" maxLength={12} required />
          {estado.erro ? <p className={s.erro} role="alert">{estado.erro}</p> : null}
          <div><Button type="submit" variant="secondary" loading={pendente}>Desligar</Button></div>
        </form>
      )}
      {estado.ok ? <p className={s.ok} role="status">{estado.ok}</p> : null}
    </div>
  );
}
