"use client";

import { useRef, type FormEvent } from "react";
import { sair } from "@/features/acesso/acoes";
import { IconLogOut } from "@/components/ui";
import { sairDoPush } from "./cliente";

// Mantém o <form action> (funciona até sem JavaScript); só antes de enviar tira o push deste aparelho.
export function BotaoSair({ className }: { className?: string }) {
  const pronto = useRef(false);
  async function aoEnviar(e: FormEvent<HTMLFormElement>) {
    if (pronto.current) return;
    e.preventDefault();
    const form = e.currentTarget;
    await sairDoPush();
    pronto.current = true;
    form.requestSubmit();
  }
  return (
    <form action={sair} onSubmit={aoEnviar}>
      <button type="submit" className={className}><span>Desconectar</span><IconLogOut size={20} /></button>
    </form>
  );
}
