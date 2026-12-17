"use client";

import { useEffect, useRef, useState } from "react";
import { IconCheck } from "@/components/ui";
import { lerEnqueteDoPost, votarEnquete } from "./acoes";
import { percentuais, restante, rotuloVotos, type EnqueteView } from "./tipos";
import s from "./enquetes.module.css";

// Número que sobe até o valor (700 ms, desacelerando). Com "reduzir movimento" vai direto ao valor.
function useContagem(alvo: number) {
  const [valor, setValor] = useState(0);
  const de = useRef(0);
  useEffect(() => {
    const reduz = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const inicio = performance.now();
    const origem = de.current;
    let id = 0;
    const passo = (t: number) => {
      const p = reduz ? 1 : Math.min(1, (t - inicio) / 700);
      const x = Math.round(origem + (alvo - origem) * (1 - Math.pow(1 - p, 3)));
      de.current = x;
      setValor(x);
      if (p < 1) id = requestAnimationFrame(passo);
    };
    id = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(id);
  }, [alvo]);
  return valor;
}

function Percentual({ alvo }: { alvo: number }) {
  return <>{useContagem(alvo)}%</>;
}

// A barra nasce em 0 e cresce até o percentual (a transição é do CSS); mudanças de voto deslizam de um valor ao outro.
function Barra({ pct }: { pct: number }) {
  const [largura, setLargura] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setLargura(pct)));
    return () => cancelAnimationFrame(id);
  }, [pct]);
  return <span className={s.barra} style={{ width: `${largura}%` }} aria-hidden="true" />;
}

type Props = { postId?: string; inicial: EnqueteView; ehAutor?: boolean };

/** Enquete dentro do post. Toque numa opção para votar; o resultado aparece com animação depois do voto (ou ao encerrar). */
export function EnqueteCard({ postId, inicial, ehAutor = false }: Props) {
  const [enquete, setEnquete] = useState(inicial);
  const [escolhendo, setEscolhendo] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [anuncio, setAnuncio] = useState("");
  const [agora, setAgora] = useState(() => Date.now());
  const relido = useRef(false);

  useEffect(() => {
    const id = setInterval(() => setAgora(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  const aberta = !enquete.encerrada && Date.parse(enquete.encerraEm) > agora;
  const mostrar = enquete.opcoes.every((o) => o.votos !== null);

  // Encerrou enquanto a pessoa olhava e o resultado ainda está escondido: busca uma vez.
  useEffect(() => {
    if (aberta || mostrar || !postId || relido.current) return;
    relido.current = true;
    void lerEnqueteDoPost(postId).then((r) => { if (r.ok) setEnquete(r.enquete); });
  }, [aberta, mostrar, postId]);

  async function votar(opcaoId: string) {
    if (!postId || !aberta || escolhendo) return;
    if (enquete.meuVoto === opcaoId) return;
    setErro(null);
    setEscolhendo(opcaoId);
    const r = await votarEnquete(postId, opcaoId).catch(() => ({ ok: false as const, erro: "Sem conexão. Tente de novo." }));
    setEscolhendo(null);
    if (r.ok) {
      setEnquete(r.enquete);
      setAnuncio("Voto registrado.");
    } else setErro(r.erro);
  }

  const votos = enquete.opcoes.map((o) => o.votos ?? 0);
  const pct = mostrar ? percentuais(votos) : votos.map(() => 0);
  const maior = Math.max(...votos);
  const rotuloTempo = restante(enquete.encerraEm, agora);
  const dica = !aberta
    ? null
    : enquete.meuVoto
      ? "Você pode mudar seu voto até a enquete encerrar."
      : mostrar
        ? null
        : "Vote para ver o resultado.";

  return (
    <section className={s.enquete} aria-label="Enquete" data-encerrada={!aberta || undefined}>
      <ul className={s.opcoes}>
        {enquete.opcoes.map((o, i) => {
          const minha = enquete.meuVoto === o.id;
          const lider = mostrar && maior > 0 && votos[i] === maior;
          return (
            <li key={o.id}>
              <button
                type="button"
                className={s.opcao}
                data-minha={minha || undefined}
                data-lider={lider || undefined}
                data-escolhendo={escolhendo === o.id || undefined}
                data-resultado={mostrar || undefined}
                aria-pressed={minha}
                disabled={!aberta || !postId || escolhendo !== null}
                onClick={() => void votar(o.id)}
                aria-label={mostrar ? `${o.texto}: ${pct[i]}% (${rotuloVotos(votos[i])})${minha ? ", seu voto" : ""}` : o.texto}
              >
                {mostrar ? <Barra pct={pct[i]} /> : null}
                <span className={s.conteudo}>
                  <span className={s.marca} aria-hidden="true">{minha ? <IconCheck size={20} /> : null}</span>
                  <span className={s.rotulo}>{o.texto}</span>
                  {mostrar ? <span className={s.pct} aria-hidden="true"><Percentual alvo={pct[i]} /></span> : null}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className={s.rodape}>
        <span>{ehAutor || mostrar ? rotuloVotos(enquete.total) : `${rotuloVotos(enquete.total)} até agora`}</span>
        <span aria-hidden="true"> · </span>
        <span suppressHydrationWarning className={aberta ? s.aberta : undefined}>{rotuloTempo}</span>
      </p>
      {dica ? <p className={s.dica}>{dica}</p> : null}
      {erro ? <p className={s.erro} role="alert">{erro}</p> : null}
      <span className="sr-only" role="status" aria-live="polite">{anuncio}</span>
    </section>
  );
}
