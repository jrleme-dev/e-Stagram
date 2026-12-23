"use client";

import { useSyncExternalStore } from "react";
import { assinarAtivo, lerAtivo, salvarAtivo } from "./preferencia";
import s from "@/features/presenca/presenca.module.css";

/** Preferências > Aparência: liga ou desliga os temas de datas festivas neste aparelho (padrão: ligado). */
export function PreferenciaFestivos() {
  const ativo = useSyncExternalStore(assinarAtivo, lerAtivo, () => true);
  return (
    <div>
      <label className={s.config}>
        <input type="checkbox" checked={ativo} onChange={(e) => salvarAtivo(e.target.checked)} />
        <span>Temas de datas festivas</span>
      </label>
      <p className={s.dica}>Natal, Ano Novo, Páscoa e outras datas mudam as cores, o logotipo e mostram uma saudação no início. Vale só para este aparelho.</p>
    </div>
  );
}
