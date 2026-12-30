"use client";

import { Button, IconPlus, IconX } from "@/components/ui";
import { DURACOES, LIMITE_OPCAO, OPCOES_MAX, OPCOES_MIN } from "./tipos";
import s from "./enquetes.module.css";

export type RascunhoEnquete = { opcoes: string[]; duracao: number };
export const rascunhoInicial = (duracao: number): RascunhoEnquete => ({ opcoes: ["", ""], duracao });

/** Campos da enquete no compositor: 2 a 4 opções e a duração. O contador do texto do post continua sendo o da pergunta. */
export function CriarEnquete({ valor, aoMudar, aoRemover, desabilitado }: {
  valor: RascunhoEnquete; aoMudar: (v: RascunhoEnquete) => void; aoRemover: () => void; desabilitado: boolean;
}) {
  const { opcoes, duracao } = valor;
  return (
    <fieldset className={s.criar} disabled={desabilitado} style={{ border: undefined, margin: 0 }}>
      <legend className="sr-only">Enquete</legend>
      <p className={s.criarTitulo}>Enquete</p>
      <p className={s.dica} style={{ margin: 0 }}>O texto acima é a pergunta. Ninguém vê quem votou em quê.</p>
      {opcoes.map((o, i) => (
        <div className={s.linhaOpcao} key={i}>
          <input
            className={s.campoOpcao}
            value={o}
            maxLength={LIMITE_OPCAO * 2}
            placeholder={`Opção ${i + 1}`}
            aria-label={`Opção ${i + 1} da enquete`}
            onChange={(e) => aoMudar({ ...valor, opcoes: opcoes.map((x, k) => (k === i ? e.target.value : x)) })}
          />
          {opcoes.length > OPCOES_MIN ? (
            <button
              type="button"
              aria-label={`Remover opção ${i + 1}`}
              onClick={() => aoMudar({ ...valor, opcoes: opcoes.filter((_, k) => k !== i) })}
              style={{ minWidth: "var(--target-size)", minHeight: "var(--target-size)", background: "transparent", border: 0, color: "var(--text-secondary)", cursor: "pointer", borderRadius: "var(--radius-full)" }}
            >
              <IconX size={20} />
            </button>
          ) : null}
        </div>
      ))}
      <div className={s.criarAcoes}>
        {opcoes.length < OPCOES_MAX ? (
          <Button variant="ghost" onClick={() => aoMudar({ ...valor, opcoes: [...opcoes, ""] })}>
            <IconPlus size={20} /> Adicionar opção
          </Button>
        ) : <span />}
        <label className={s.duracao}>
          Duração
          <select value={duracao} onChange={(e) => aoMudar({ ...valor, duracao: Number(e.target.value) })}>
            {DURACOES.map((d) => <option key={d.min} value={d.min}>{d.rotulo}</option>)}
          </select>
        </label>
        <Button variant="ghost" onClick={aoRemover}>Remover enquete</Button>
      </div>
    </fieldset>
  );
}

/** Como a enquete fica no cartão, para a prévia do tema: só visual, sem voto nem foco. */
export function PreviaEnquete({ opcoes }: { opcoes: string[] }) {
  return (
    <div className={s.enquete}>
      <ul className={s.opcoes}>
        {opcoes.map((o, i) => (
          <li key={i}>
            <span className={s.opcao} style={{ pointerEvents: "none" }}>
              <span className={s.conteudo}><span className={s.rotulo}>{o.trim() || `Opção ${i + 1}`}</span></span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
