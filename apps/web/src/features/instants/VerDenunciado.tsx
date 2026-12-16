"use client";

import { useState } from "react";
import { Button } from "@/components/ui";
import { verInstantDenunciado } from "./acoes";
import s from "./instants.module.css";

// Admin: só Instants denunciados (retidos). Cada clique é uma leitura registrada na auditoria, antes da URL ser gerada.
export function VerDenunciado({ id }: { id: string }) {
  const [estado, setEstado] = useState<"fechado" | "carregando" | "aberto" | "erro">("fechado");
  const [url, setUrl] = useState<string | null>(null);
  const [legenda, setLegenda] = useState<string | null>(null);

  async function ver() {
    setEstado("carregando");
    const r = await verInstantDenunciado(id).catch(() => ({ ok: false as const }));
    if (!r.ok) return setEstado("erro");
    setUrl(r.url);
    setLegenda(r.legenda);
    setEstado("aberto");
  }

  return (
    <div className={s.admin}>
      {estado !== "aberto" ? (
        <>
          <Button variant="secondary" onClick={() => void ver()} loading={estado === "carregando"}>Ver foto (fica registrado na auditoria)</Button>
          {estado === "erro" ? <p className={s.erro} role="alert">Não foi possível abrir: o Instant pode já ter sido removido.</p> : null}
        </>
      ) : (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url ?? ""} alt="Foto do Instant denunciado" className={s.previaAdmin} referrerPolicy="no-referrer" />
          {legenda ? <p>{legenda}</p> : null}
        </>
      )}
    </div>
  );
}
