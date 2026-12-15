"use client";

import { useState } from "react";
import { IconHeart, IconHeartFill } from "@/components/ui";
import s from "./social.module.css";

// Atualização otimista local (prévia). Na fatia 4 reconcilia com o servidor e reverte em falha.
export function LikeButton({ inicial, total }: { inicial: boolean; total: number }) {
  const [curtido, setCurtido] = useState(inicial);
  const n = total + (curtido === inicial ? 0 : curtido ? 1 : -1);
  return (
    <button
      type="button"
      className={s.action}
      aria-pressed={curtido}
      aria-label={curtido ? `Descurtir, ${n} curtidas` : `Curtir, ${n} curtidas`}
      onClick={() => setCurtido((v) => !v)}
      data-like={curtido || undefined}
    >
      {curtido ? <IconHeartFill size={20} /> : <IconHeart size={20} />}
      <span aria-hidden="true">{n}</span>
    </button>
  );
}
