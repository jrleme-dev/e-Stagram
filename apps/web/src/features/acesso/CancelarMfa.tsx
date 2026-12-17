"use client";

import Link from "next/link";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui";
import { sair } from "./acoes";
import s from "./acesso.module.css";

function Enviar() {
  const { pending } = useFormStatus();
  return <Button type="submit" variant="ghost" block loading={pending}>Sair da conta</Button>;
}

/** Saída da verificação em duas etapas: encerra só esta sessão e volta ao login. */
export function CancelarMfa({ voltarPara }: { voltarPara?: string }) {
  return (
    <div className={s.saidaMfa}>
      {voltarPara ? <Link href={voltarPara} className={s.linkCancelar}>Cancelar</Link> : null}
      <form action={sair}><Enviar /></form>
    </div>
  );
}
