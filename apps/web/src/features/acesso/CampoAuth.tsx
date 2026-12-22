"use client";

import { useId, type InputHTMLAttributes, type ReactNode } from "react";
import { IconAlert } from "@/components/ui";
import s from "./acesso.module.css";

type Props = InputHTMLAttributes<HTMLInputElement> & {
  rotulo: string;
  icone: ReactNode;
  /** Link ou botão à direita do rótulo (ex.: "Esqueceu sua senha?"). */
  acaoRotulo?: ReactNode;
  /** Botão à direita dentro do campo (ex.: mostrar/ocultar senha). */
  fim?: ReactNode;
  erro?: string;
  dica?: string;
};

// Rótulo persistente + ícone + campo de 54 px. O erro é texto com ícone e aria-invalid (nunca só cor).
export function CampoAuth({ rotulo, icone, acaoRotulo, fim, erro, dica, ...rest }: Props) {
  const id = useId();
  const descr = erro ? `${id}-erro` : dica ? `${id}-dica` : undefined;
  return (
    <div className={`${s.campoAuth} ${erro ? s.campoErro : ""}`}>
      <div className={s.campoLinha}>
        <label htmlFor={id}>{rotulo}</label>
        {acaoRotulo}
      </div>
      <div className={s.controleAuth}>
        {icone}
        <input id={id} aria-invalid={erro ? true : undefined} aria-describedby={descr} {...rest} />
        {fim}
      </div>
      {erro ? <p className={s.msgErro} id={`${id}-erro`}><IconAlert size={20} /><span>{erro}</span></p> : dica ? <p className={s.dicaAuth} id={`${id}-dica`}>{dica}</p> : null}
    </div>
  );
}
