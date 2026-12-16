"use client";

import { useState, useTransition } from "react";
import { definirMostrarPresenca } from "./acoes";
import s from "./presenca.module.css";

export function ConfigPresenca({ inicial }: { inicial: boolean }) {
  const [mostrar, setMostrar] = useState(inicial);
  const [erro, setErro] = useState(false);
  const [pendente, iniciar] = useTransition();
  function mudar(valor: boolean) {
    setMostrar(valor);
    setErro(false);
    iniciar(async () => {
      const r = await definirMostrarPresenca(valor).catch(() => ({ ok: false }));
      if (!r.ok) { setMostrar(!valor); setErro(true); }
    });
  }
  return (
    <div>
      <label className={s.config}>
        <input type="checkbox" checked={mostrar} disabled={pendente} onChange={(e) => mudar(e.target.checked)} />
        <span>Mostrar para os outros quando estou online</span>
      </label>
      <p className={s.dica}>Desligado, você aparece sempre como offline para os outros (e continua vendo o status deles).</p>
      {erro ? <p role="alert" className={s.dica}>Não foi possível salvar agora. Tente de novo.</p> : null}
    </div>
  );
}
