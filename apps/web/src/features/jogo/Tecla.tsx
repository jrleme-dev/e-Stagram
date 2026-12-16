"use client";

import s from "./jogo.module.css";

export function Tecla({ classe, rotulo, seta, dx, dy, aoSegurar, aoSoltar }: {
  classe: string; rotulo: string; seta: string; dx: number; dy: number; aoSegurar: (dx: number, dy: number) => void; aoSoltar: () => void;
}) {
  return (
    <button
      type="button"
      className={`${s.tecla} ${classe}`}
      aria-label={rotulo}
      onPointerDown={(ev) => { ev.preventDefault(); aoSegurar(dx, dy); }}
      onPointerUp={aoSoltar}
      onPointerLeave={aoSoltar}
      onPointerCancel={aoSoltar}
      // Ativação por teclado/leitor de tela (clique sem ponteiro): um passo só.
      onClick={(ev) => { if (ev.detail === 0) { aoSegurar(dx, dy); setTimeout(aoSoltar, 150); } }}
    >
      {seta}
    </button>
  );
}
