"use client";

import { useId, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import s from "./acesso.module.css";

const TAMANHO = 6;

// Código TOTP em seis caixas (como na prancha). Um campo escondido `codigo` leva os dígitos juntos ao servidor, que
// continua validando o formato. Aceita colar o código inteiro e o preenchimento automático do aparelho (one-time-code).
export function CampoCodigo() {
  const rotulo = useId();
  const [digitos, setDigitos] = useState<string[]>(() => Array(TAMANHO).fill(""));
  const caixas = useRef<(HTMLInputElement | null)[]>([]);

  function preencher(aPartir: number, texto: string) {
    const so = texto.replace(/\D/g, "").slice(0, TAMANHO - aPartir);
    if (!so) return;
    setDigitos((d) => {
      const n = [...d];
      for (let i = 0; i < so.length; i++) n[aPartir + i] = so[i];
      return n;
    });
    caixas.current[Math.min(aPartir + so.length, TAMANHO - 1)]?.focus();
  }

  function aoDigitar(i: number, valor: string) {
    if (valor === "") return setDigitos((d) => d.map((x, k) => (k === i ? "" : x)));
    preencher(i, valor);
  }

  function aoTeclar(i: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !digitos[i] && i > 0) {
      e.preventDefault();
      setDigitos((d) => d.map((x, k) => (k === i - 1 ? "" : x)));
      caixas.current[i - 1]?.focus();
    } else if (e.key === "ArrowLeft" && i > 0) {
      e.preventDefault();
      caixas.current[i - 1]?.focus();
    } else if (e.key === "ArrowRight" && i < TAMANHO - 1) {
      e.preventDefault();
      caixas.current[i + 1]?.focus();
    }
  }

  function aoColar(e: ClipboardEvent<HTMLInputElement>) {
    e.preventDefault();
    preencher(0, e.clipboardData.getData("text"));
  }

  return (
    <div role="group" aria-labelledby={rotulo} className={s.codigoGrupo}>
      <span id={rotulo} className="sr-only">Código de 6 dígitos</span>
      <input type="hidden" name="codigo" value={digitos.join("")} />
      <div className={s.codigoCaixas}>
        {digitos.map((d, i) => (
          <input
            key={i}
            ref={(el) => { caixas.current[i] = el; }}
            className={s.codigoCaixa}
            value={d}
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={i === 0 ? TAMANHO : 1}
            autoComplete={i === 0 ? "one-time-code" : "off"}
            aria-label={`Dígito ${i + 1} de ${TAMANHO}`}
            required
            autoFocus={i === 0}
            onChange={(e) => aoDigitar(i, e.target.value)}
            onKeyDown={(e) => aoTeclar(i, e)}
            onPaste={aoColar}
            onFocus={(e) => e.target.select()}
          />
        ))}
      </div>
    </div>
  );
}
