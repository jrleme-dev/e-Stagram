"use client";

import { useEffect, useId, useRef, useState } from "react";
import { IconHeart } from "@/components/ui";
import { ListaReacoes } from "@/features/interacoes/ListaReacoes";
import { emojiDaReacao, REACOES, rotuloDaReacao } from "@/features/interacoes/reacoes-tipos";
import { useOnline } from "@/lib/conectividade";
import { CurtidaProvider, useCurtida } from "./CurtidaContexto";
import s from "./social.module.css";

type Props = { inicial: boolean; total: number; postId?: string; reacoes?: import("@/features/interacoes/reacoes-tipos").ResumoReacoes };

// Dentro de um CurtidaProvider (PostCard), compartilha o estado com o duplo toque na imagem.
// Sozinho, cria o próprio provider.
export function LikeButton(props: Props) {
  const ctx = useCurtida();
  if (ctx) return <BarraReacoes temAlvo={props.postId !== undefined} />;
  return (
    <CurtidaProvider alvoId={props.postId} curtido={props.inicial} total={props.total} reacoes={props.reacoes}>
      <BarraReacoes temAlvo={props.postId !== undefined} />
    </CurtidaProvider>
  );
}

/**
 * Botão principal (reagir com ❤️ ou tirar a minha reação), seletor com as 6 reações (botão ao lado; Esc fecha)
 * e o resumo de quem reagiu de cada jeito. Usado em posts e comentários.
 */
export function BarraReacoes({ temAlvo, compacta = false }: { temAlvo: boolean; compacta?: boolean }) {
  const c = useCurtida()!;
  const online = useOnline();
  const [aberto, setAberto] = useState(false);
  const [verQuem, setVerQuem] = useState(false);
  const raiz = useRef<HTMLSpanElement>(null);
  const idMenu = useId();
  const desabilitado = !online && temAlvo;
  const minhaEmoji = emojiDaReacao(c.resumo.minha);

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => { if (raiz.current && !raiz.current.contains(e.target as Node)) setAberto(false); };
    document.addEventListener("pointerdown", fora);
    return () => document.removeEventListener("pointerdown", fora);
  }, [aberto]);

  const resumoTexto = c.resumo.contagens.map((x) => `${x.qtd} ${rotuloDaReacao(x.codigo) ?? "reação"}`).join(", ");
  return (
    <>
      <span ref={raiz} className={s.reacoes} onKeyDown={(e) => { if (e.key === "Escape") setAberto(false); }}>
        <button
          type="button"
          className={s.action}
          aria-pressed={c.curtido}
          aria-label={c.curtido ? `Tirar minha reação (${rotuloDaReacao(c.resumo.minha)}), ${c.total} no total` : `Curtir, ${c.total} reações`}
          onClick={() => void c.alternar()}
          disabled={desabilitado}
          data-like={c.curtido || undefined}
          data-pendente={c.pendente || undefined}
          aria-busy={c.pendente || undefined}
        >
          {minhaEmoji ? <span className={s.emojiReacao} aria-hidden="true">{minhaEmoji}</span> : <IconHeart size={20} />}
          <span aria-hidden="true">{c.total}</span>
        </button>
        <button
          type="button"
          className={s.seletorBotao}
          aria-label="Escolher uma reação"
          aria-haspopup="true"
          aria-expanded={aberto}
          aria-controls={idMenu}
          onClick={() => setAberto((v) => !v)}
          disabled={desabilitado}
        >
          <span aria-hidden="true">▾</span>
        </button>
        {aberto ? (
          <div id={idMenu} role="group" aria-label="Reações" className={s.seletor} data-compacta={compacta || undefined}>
            {REACOES.map((r) => (
              <button
                key={r.codigo}
                type="button"
                className={s.reacaoOpcao}
                aria-label={r.rotulo}
                aria-pressed={c.resumo.minha === r.codigo}
                title={r.rotulo}
                autoFocus={r.codigo === "coracao"}
                onClick={() => { setAberto(false); void c.reagir(r.codigo); }}
              >
                {r.emoji}
              </button>
            ))}
          </div>
        ) : null}
      </span>
      {c.resumo.contagens.length > 0 ? (
        c.alvoId ? (
          <button type="button" className={`${s.resumoReacoes} ${s.resumoBotao}`} aria-haspopup="dialog" onClick={() => setVerQuem(true)}
            aria-label={`Reações: ${resumoTexto}. Ver quem reagiu`}>
            {c.resumo.contagens.slice(0, 3).map((x) => (
              <span key={x.codigo} aria-hidden="true">{emojiDaReacao(x.codigo)} {x.qtd}</span>
            ))}
          </button>
        ) : (
          <span className={s.resumoReacoes} role="img" aria-label={`Reações: ${resumoTexto}`}>
            {c.resumo.contagens.slice(0, 3).map((x) => (
              <span key={x.codigo} aria-hidden="true">{emojiDaReacao(x.codigo)} {x.qtd}</span>
            ))}
          </span>
        )
      ) : null}
      {c.alvoId && verQuem ? <ListaReacoes onFechar={() => setVerQuem(false)} tipo={c.tipo} alvoId={c.alvoId} /> : null}
      <span role="status" className={c.aviso ? s.avisoAcao : "sr-only"}>{c.aviso}</span>
    </>
  );
}
