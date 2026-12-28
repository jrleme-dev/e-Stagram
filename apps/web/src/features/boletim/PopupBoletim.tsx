"use client";

import { useState } from "react";
import { Button, Dialog, IconCheck } from "@/components/ui";
import { CampoAniversario } from "@/features/aniversarios/CampoAniversario";
import { marcarBoletimLido } from "./acoes";
import { primeiroNome, type Boletim } from "./boletim";
import s from "./boletim.module.css";

/** Popup do boletim de novidades: aparece uma vez por pessoa depois de cada deploy; fechar (Entendi, X ou Esc) marca como lido. */
export function PopupBoletim({ boletim }: { boletim: Boletim | null }) {
  // Guarda o que já foi dispensado nesta sessão da página: uma navegação com resposta antiga do servidor não reabre o popup.
  const [dispensados, setDispensados] = useState<string[]>([]);
  if (!boletim || dispensados.includes(boletim.id)) return null;

  function fechar(b: Boletim) {
    setDispensados((a) => [...a, b.id]);
    void marcarBoletimLido(b.id);
  }

  return (
    <Dialog aberto onFechar={() => fechar(boletim)} titulo={boletim.titulo} acoes={<Button onClick={() => fechar(boletim)}>{boletim.pedeAniversario ? "Agora não" : "Entendi"}</Button>}>
      <div className={s.corpo}>
        <p className={s.saudacao}>Olá, {primeiroNome(boletim.nome)}! Veja o que mudou no e-Stagram.</p>
        {boletim.resumo ? <p className={s.resumo}>{boletim.resumo}</p> : null}
        <ul className={s.lista}>
          {boletim.itens.map((i, n) => (
            <li key={n} className={s.item}>
              <span className={s.marca} aria-hidden="true"><IconCheck size={20} /></span>
              <div>
                <strong>{i.titulo}</strong>
                <p>{i.texto}</p>
              </div>
            </li>
          ))}
        </ul>
        {boletim.pedeAniversario ? (
          <section className={s.aniversario} aria-labelledby="boletim-aniv">
            <h3 id="boletim-aniv">Preencha sua data de aniversário</h3>
            <CampoAniversario inicial={null} />
            <p className={s.agora}>Se preferir, toque em Agora não. Não perguntaremos de novo, e você pode informar depois em Editar perfil.</p>
          </section>
        ) : null}
        <small className={s.versao}>Versão {boletim.versao}</small>
      </div>
    </Dialog>
  );
}
