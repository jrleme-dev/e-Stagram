"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Banner, Button } from "@/components/ui";
import { responderQuiz, type ResultadoQuiz } from "./acoes";
import { letra, type Quiz } from "./tipos";
import s from "./agenda.module.css";

type Resultado = { escolhida: number; correta: number; acertou: boolean; explicacao: string | null };

// O gabarito nunca chega aqui antes da resposta: o servidor só devolve "correta" e "explicação" depois que o banco gravou a resposta.
// O botão fica bloqueado durante o envio, mas quem garante a resposta única é o banco (chave primária).
export function QuizCartao({ edicaoId, quiz, previa = false }: { edicaoId: string; quiz: Quiz; previa?: boolean }) {
  const nome = useId();
  const router = useRouter();
  const [escolha, setEscolha] = useState<number | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [resultado, setResultado] = useState<Resultado | null>(
    quiz.resposta ? { escolhida: quiz.resposta.escolhida, correta: quiz.resposta.correta, acertou: quiz.resposta.acertou, explicacao: quiz.resposta.explicacao } : null,
  );
  const respondido = resultado !== null;

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (previa || escolha === null || enviando || respondido) return;
    setEnviando(true);
    setErro(null);
    const r: ResultadoQuiz = await responderQuiz(edicaoId, escolha).catch(() => ({ ok: false as const, motivo: "indisponivel" as const }));
    setEnviando(false);
    if (r.ok) {
      setResultado({ escolhida: r.escolhida, correta: r.correta, acertou: r.acertou, explicacao: r.explicacao });
      router.refresh();
      return;
    }
    setErro(
      r.motivo === "limite" ? "Muitas tentativas seguidas. Aguarde um instante e tente de novo."
      : r.motivo === "nao_encontrada" ? "Este quiz não está mais disponível."
      : "Não foi possível registrar sua resposta agora. Nada foi contado; tente de novo.",
    );
  }

  return (
    <form onSubmit={(e) => void enviar(e)} className={s.quizForm}>
      <fieldset className={s.quizForm}>
        <legend className={s.pergunta}>{quiz.pergunta}</legend>
        <div className={s.opcoes}>
          {quiz.alternativas.map((a, i) => {
            const certa = respondido && resultado.correta === i;
            const minha = respondido && resultado.escolhida === i;
            const errada = minha && !certa;
            return (
              <label key={i} className={`${s.opcao} ${certa ? s.opcaoCerta : ""} ${errada ? s.opcaoErrada : ""}`}>
                <input
                  type="radio" name={nome} value={i} checked={respondido ? minha : escolha === i}
                  disabled={respondido || enviando || previa} onChange={() => setEscolha(i)}
                />
                <span className={s.letra} aria-hidden="true">{letra(i)}</span>
                <span className={s.respostaTexto}>{a}</span>
                {certa ? <span className={s.marca}>Resposta correta</span> : errada ? <span className={s.marca}>Sua resposta</span> : null}
              </label>
            );
          })}
        </div>
      </fieldset>

      {respondido ? (
        <div className={`${s.resultado} ${resultado.acertou ? "" : s.resultadoErrou}`} role="status">
          <h3>{resultado.acertou ? "Resposta correta!" : "Não foi dessa vez."}</h3>
          <p>
            {resultado.acertou ? "Você marcou " : "A resposta certa era "}
            <strong>{letra(resultado.correta)}</strong>
            {resultado.acertou ? "." : `. Você marcou ${letra(resultado.escolhida)}.`}
            {resultado.explicacao ? ` ${resultado.explicacao}` : ""}
          </p>
        </div>
      ) : (
        <div className={s.quizRodape}>
          <Button type="submit" loading={enviando} disabled={previa || escolha === null}>Responder</Button>
          <span className={s.mudo}>Só dá para responder uma vez. A correção aparece depois.</span>
        </div>
      )}
      {previa ? <div className={s.previaAviso}><Banner>Prévia: o quiz não recebe respostas aqui.</Banner></div> : null}
      <p role="alert" className={erro ? s.erro : "sr-only"}>{erro ?? ""}</p>
    </form>
  );
}
