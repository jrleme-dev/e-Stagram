"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button, Dialog } from "@/components/ui";
import { marcarCartaoVisto, ocultarCartao } from "./acoes";
import { BaloesFesta, ConfeteFesta, ParedeFesta, Rostos } from "./ArteFesta";
import { tituloCartao, type CartaoAniversario as Cartao } from "./tipos";
import s from "./aniversarios.module.css";

/**
 * Cartão do dia de aniversário (post do sistema criado pelo banco). A animação (balões e confete) toca duas vezes quando o
 * cartão entra na área visível pela primeira vez para a pessoa (estado `visto` no banco, vale em web e Android) e para; depois
 * fica no repouso. "Remover animações" e movimento reduzido já são tratados pelo CSS global. O resumo do mês nunca marca "visto".
 */
export function CartaoAniversario({ postId, cartao, real }: { postId: string; cartao: Cartao; real: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [fase, setFase] = useState<"espera" | "toca" | "parado">(cartao.visto ? "parado" : "espera");
  const [oculto, setOculto] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const avisou = useRef(false);

  useEffect(() => {
    if (fase !== "espera") return;
    const el = ref.current;
    if (!el) return;
    const tocar = () => {
      setFase("toca");
      if (real && !avisou.current) {
        avisou.current = true;
        void marcarCartaoVisto(postId);
      }
    };
    if (typeof IntersectionObserver === "undefined") {
      tocar();
      return;
    }
    const io = new IntersectionObserver((itens) => {
      if (itens.some((i) => i.isIntersecting)) {
        tocar();
        io.disconnect();
      }
    }, { threshold: 0.5 });
    io.observe(el);
    return () => io.disconnect();
  }, [fase, postId, real]);

  if (oculto) return null;
  const { pessoas } = cartao;
  const unica = pessoas.length === 1;
  const minha = pessoas.some((p) => p.eu);

  function ocultar() {
    setErro(null);
    iniciar(async () => {
      const r = await ocultarCartao(postId);
      if (r.ok) { setConfirmar(false); setOculto(true); } else setErro("Não foi possível ocultar agora. Tente de novo em instantes.");
    });
  }

  return (
    <div ref={ref} className={s.celebrate} data-fase={fase}>
      <ParedeFesta />
      <ConfeteFesta />
      <Rostos pessoas={pessoas} variante="cartao" />
      <h2 className={s.titulo}>{tituloCartao(pessoas)}</h2>
      {!unica ? (
        <p className={s.nomes}>
          {pessoas.map((p) => <Link key={p.id} href={`/u/${p.usuario}`}>{p.nome}</Link>)}
        </p>
      ) : null}
      <p className={s.convite}>Deixe seu parabéns nos comentários.</p>
      {minha && real ? <div className={s.botao}><Button variant="secondary" onClick={() => setConfirmar(true)}>Ocultar meu cartão</Button></div> : null}
      <BaloesFesta />
      <Dialog aberto={confirmar} onFechar={() => setConfirmar(false)} titulo="Ocultar meu cartão?">
        <div className={s.confirma}>
          <p>O cartão deste ano ficará oculto para todos e não voltará, mesmo que você cadastre a data de novo.</p>
          {erro ? <p className={s.erro} role="alert">{erro}</p> : null}
          <div className={s.confirmaAcoes}>
            <Button variant="secondary" onClick={() => setConfirmar(false)} disabled={pendente}>Cancelar</Button>
            <Button variant="danger" onClick={ocultar} loading={pendente}>Ocultar cartão</Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
