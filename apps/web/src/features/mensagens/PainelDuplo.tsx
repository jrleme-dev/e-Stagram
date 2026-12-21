"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { ProvedorListaOcultas } from "./ListaOcultas";
import s from "./mensagens.module.css";

// Lista de conversas (290 px) e conversa aberta lado a lado no desktop; no mobile, uma tela por vez (v2.0 DM-01/02).
export function PainelDuplo({ lista, children }: { lista: ReactNode; children: ReactNode }) {
  const aberta = usePathname() !== "/mensagens";
  return (
    <ProvedorListaOcultas>
      <div className={s.painelDuplo} data-aberta={aberta || undefined}>
        <section className={s.colunaLista} aria-label="Conversas">{lista}</section>
        <section className={s.colunaConversa}>{children}</section>
      </div>
    </ProvedorListaOcultas>
  );
}
