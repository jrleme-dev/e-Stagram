"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui";
import { confirmarMfa, iniciarMfa, verificarMfa } from "./acoes";
import { CampoCodigo } from "./CampoCodigo";
import type { EstadoForm } from "./estado";
import s from "./acesso.module.css";

export function FormVerificarMfa({ proxima }: { proxima?: string }) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(verificarMfa, {});
  return (
    <form action={acao} className={`${s.form} ${s.formMfa}`}>
      <input type="hidden" name="proxima" value={proxima ?? ""} />
      <CampoCodigo />
      {estado.erro ? <p className={s.erro} role="alert">{estado.erro}</p> : null}
      <Button type="submit" block loading={pendente}>Verificar</Button>
    </form>
  );
}

export function FormConfigurarMfa({ proxima = "/" }: { proxima?: string }) {
  // Uma única ação em duas etapas: sem fator no estado = iniciar (gera QR); com fator = confirmar o código.
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(
    async (anterior, fd) => (anterior.fatorId ? confirmarMfa(anterior, fd) : iniciarMfa()),
    {},
  );

  if (!estado.fatorId) {
    return (
      <form action={acao} className={`${s.form} ${s.formMfa}`}>
        {estado.erro ? <p className={s.erro} role="alert">{estado.erro}</p> : null}
        <Button type="submit" block loading={pendente}>Começar</Button>
      </form>
    );
  }
  return (
    <form action={acao} className={`${s.form} ${s.formMfa}`}>
      <input type="hidden" name="fatorId" value={estado.fatorId} />
      <input type="hidden" name="proxima" value={proxima} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className={s.qr} src={estado.qr} alt="QR code para o aplicativo autenticador" width={200} height={200} />
      <p className={s.texto}>Sem câmera? Digite esta chave no aplicativo:</p>
      <code className={s.segredo}>{estado.segredo}</code>
      <CampoCodigo />
      {estado.erro ? <p className={s.erro} role="alert">{estado.erro}</p> : null}
      <Button type="submit" block loading={pendente}>Ativar</Button>
    </form>
  );
}
