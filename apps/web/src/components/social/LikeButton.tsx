"use client";

import { useRef, useState } from "react";
import { IconHeart, IconHeartFill } from "@/components/ui";
import { alternarCurtida } from "@/features/interacoes/acoes";
import { useOnline } from "@/lib/conectividade";
import s from "./social.module.css";

type Props = { inicial: boolean; total: number; postId?: string };

// Com `postId`: otimista, reconcilia com o total devolvido pelo banco e reverte em falha.
// Sem `postId` (prévia com dados fictícios): só estado local.
export function LikeButton({ inicial, total, postId }: Props) {
  const [curtido, setCurtido] = useState(inicial);
  const [n, setN] = useState(total);
  const [aviso, setAviso] = useState("");
  const [pendente, setPendente] = useState(false);
  const ocupado = useRef(false);
  const online = useOnline();

  async function alternar() {
    const novo = !curtido;
    if (!postId) {
      setCurtido(novo);
      setN((v) => v + (novo ? 1 : -1));
      return;
    }
    if (ocupado.current) return;
    ocupado.current = true;
    setPendente(true);
    const antes = { curtido, n };
    setAviso("");
    setCurtido(novo);
    setN((v) => Math.max(0, v + (novo ? 1 : -1)));
    const r = await alternarCurtida(postId, novo).catch(() => ({ ok: false as const, motivo: "indisponivel" as const }));
    if (r.ok) setN(r.total);
    else {
      setCurtido(antes.curtido);
      setN(antes.n);
      setAviso(r.motivo === "limite" ? "Muitas ações seguidas. Aguarde um minuto." : "Não foi possível curtir agora. Tente de novo.");
    }
    ocupado.current = false;
    setPendente(false);
  }

  return (
    <>
      <button
        type="button"
        className={s.action}
        aria-pressed={curtido}
        aria-label={curtido ? `Descurtir, ${n} curtidas` : `Curtir, ${n} curtidas`}
        onClick={() => void alternar()}
        disabled={!online && postId !== undefined}
        data-like={curtido || undefined}
        data-pendente={pendente || undefined}
        aria-busy={pendente || undefined}
      >
        {curtido ? <IconHeartFill size={20} /> : <IconHeart size={20} />}
        <span aria-hidden="true">{n}</span>
      </button>
      <span role="status" className={aviso ? s.avisoAcao : "sr-only"}>{aviso}</span>
    </>
  );
}
