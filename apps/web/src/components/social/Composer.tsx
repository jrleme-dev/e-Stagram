"use client";

import { useState } from "react";
import { Avatar, Button, IconImage, useToast } from "@/components/ui";
import s from "./social.module.css";

const LIMITE = 280;
// Conta por pontos de código Unicode (proposta da spec §6); a regra final vem com as constraints do banco.
const contar = (t: string) => Array.from(t).length;

export function Composer({ nome }: { nome: string }) {
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const { avisar } = useToast();
  const n = contar(texto);
  const perto = n >= LIMITE - 20;
  const passou = n > LIMITE;
  const vazio = texto.trim().length === 0;

  function enviar() {
    setEnviando(true);
    setTimeout(() => {
      setEnviando(false);
      setTexto("");
      avisar("Prévia de interface: nada foi publicado.");
    }, 600);
  }

  return (
    <form className={s.composer} onSubmit={(e) => { e.preventDefault(); if (!vazio && !passou && !enviando) enviar(); }}>
      <Avatar nome={nome} size={40} />
      <div className={s.composerMain}>
        <label htmlFor="composer-texto" className="sr-only">O que você quer compartilhar?</label>
        <textarea
          id="composer-texto"
          className={s.composerText}
          placeholder="O que você quer compartilhar?"
          rows={3}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          aria-describedby="composer-contador"
          aria-invalid={passou || undefined}
        />
        <div className={s.composerBar}>
          <button type="button" className={s.attach} disabled title="Imagens chegam na fatia 3">
            <IconImage size={20} /> <span>Adicionar imagens (até 4)</span>
          </button>
          <span
            id="composer-contador"
            className={s.counter}
            data-alerta={perto || undefined}
            aria-live="off"
          >
            {n}/{LIMITE}
            {passou ? <span> · acima do limite</span> : perto ? <span className="sr-only"> · perto do limite</span> : null}
          </span>
          <Button type="submit" loading={enviando} disabled={vazio || passou}>Publicar</Button>
        </div>
      </div>
    </form>
  );
}
