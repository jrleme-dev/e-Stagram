"use client";

import { useSyncExternalStore } from "react";
import { assinarAtivo, lerAtivo, lerEfeitos, lerRemoverAnimacoes, salvarAtivo, salvarEfeitos, salvarRemoverAnimacoes } from "./preferencia";
import s from "@/features/presenca/presenca.module.css";

/** Preferências > Aparência: temas de datas festivas e, dentro deles, os efeitos decorativos (ambos ligados por padrão, só neste aparelho). */
export function PreferenciaFestivos() {
  const ativo = useSyncExternalStore(assinarAtivo, lerAtivo, () => true);
  const efeitos = useSyncExternalStore(assinarAtivo, lerEfeitos, () => true);
  return (
    <div>
      <label className={s.config}>
        <input type="checkbox" checked={ativo} onChange={(e) => salvarAtivo(e.target.checked)} />
        <span>Temas de datas festivas</span>
      </label>
      <p className={s.dica}>Natal, Ano Novo, Páscoa e outras datas mudam as cores, o logotipo e mostram uma saudação no início. Vale só para este aparelho.</p>
      <label className={s.config} style={{ marginTop: "var(--space-3)", marginLeft: "var(--space-5)", opacity: ativo ? 1 : 0.6 }}>
        <input type="checkbox" checked={efeitos} disabled={!ativo} onChange={(e) => salvarEfeitos(e.target.checked)} />
        <span>Efeitos decorativos</span>
      </label>
      <p className={s.dica} style={{ marginLeft: "var(--space-5)" }}>
        Bordas, enfeites, motivos e brilhos das datas. Desligados, ficam só as cores e a saudação. {ativo ? "" : "Ligue os temas para usar."}
      </p>
    </div>
  );
}

/** Preferências > Aparência: remove todas as animações e transições do app (as decorações estáticas continuam). */
export function PreferenciaAnimacoes() {
  const quieto = useSyncExternalStore(assinarAtivo, lerRemoverAnimacoes, () => false);
  return (
    <div>
      <label className={s.config}>
        <input type="checkbox" checked={quieto} onChange={(e) => salvarRemoverAnimacoes(e.target.checked)} />
        <span>Remover animações</span>
      </label>
      <p className={s.dica}>Desliga brilhos, transições e movimentos do app neste aparelho. Foco e estados continuam visíveis.</p>
    </div>
  );
}
