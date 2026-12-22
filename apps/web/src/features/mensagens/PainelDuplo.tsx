"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { ProvedorListaOcultas } from "./ListaOcultas";
import { NovaConversa } from "./NovaConversa";
import s from "./mensagens.module.css";

// Lista de conversas (290 px) e conversa aberta lado a lado no desktop; no mobile, uma tela por vez (v2.0 DM-01/02).
export function PainelDuplo({ lista, children }: { lista: ReactNode; children: ReactNode }) {
  const aberta = usePathname() !== "/mensagens";
  return (
    <ProvedorListaOcultas>
      <div className={s.pagina} data-aberta={aberta || undefined}>
        <div className={s.paginaCabeca}><h1 className={s.paginaTitulo}>Conversas</h1><NovaConversa /></div>
        <div className={s.painelDuplo} data-aberta={aberta || undefined}>
          <section className={s.colunaLista} aria-label="Caixa de entrada">{lista}</section>
          <section className={s.colunaConversa}>{children}</section>
        </div>
      </div>
    </ProvedorListaOcultas>
  );
}
