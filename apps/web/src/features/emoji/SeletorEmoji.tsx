"use client";

import { useEffect, useId, useRef, useState } from "react";
import { GRUPOS_EMOJI, inserirNoCursor } from "./lista";
import s from "./emoji.module.css";

type Props = {
  /** Campo de texto que recebe o emoji, na posição do cursor. */
  campo: React.RefObject<HTMLTextAreaElement | null>;
  valor: string;
  aoMudar: (novo: string) => void;
  desabilitado?: boolean;
};

// Botão 😊 que abre uma grade de emojis; escolher insere no cursor e mantém o foco no campo. Fecha com Esc ou clique fora.
export function SeletorEmoji({ campo, valor, aoMudar, desabilitado }: Props) {
  const [aberto, setAberto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  const idPainel = useId();

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => { if (raiz.current && !raiz.current.contains(e.target as Node)) setAberto(false); };
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") { setAberto(false); campo.current?.focus(); } };
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", tecla);
    return () => { document.removeEventListener("mousedown", fora); document.removeEventListener("keydown", tecla); };
  }, [aberto, campo]);

  function escolher(emoji: string) {
    const el = campo.current;
    const r = inserirNoCursor(valor, el?.selectionStart ?? valor.length, el?.selectionEnd ?? valor.length, emoji);
    aoMudar(r.texto);
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(r.cursor, r.cursor); });
  }

  return (
    <div className={s.raiz} ref={raiz}>
      <button
        type="button"
        className={s.botao}
        aria-label="Inserir emoji"
        aria-expanded={aberto}
        aria-controls={aberto ? idPainel : undefined}
        disabled={desabilitado}
        onClick={() => setAberto((a) => !a)}
      >
        <span aria-hidden="true">😊</span>
      </button>
      {aberto ? (
        <div id={idPainel} role="dialog" aria-label="Escolher emoji" className={s.painel}>
          {GRUPOS_EMOJI.map((g) => (
            <section key={g.nome} aria-label={g.nome}>
              <h3 className={s.grupo}>{g.nome}</h3>
              <ul className={s.grade}>
                {g.itens.map((e) => (
                  <li key={e}>
                    <button type="button" className={s.emoji} onClick={() => escolher(e)} aria-label={e}>{e}</button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : null}
    </div>
  );
}
