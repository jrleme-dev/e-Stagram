"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import s from "./ui.module.css";
import { cx } from "./cx";
import { IconButton } from "./IconButton";
import { IconX } from "./icons";

type Props = { aberto: boolean; onFechar: () => void; titulo: string; children: ReactNode; acoes?: ReactNode; variante?: "dialog" | "sheet" };

// <dialog> nativo: foco contido, Esc fecha, foco volta ao gatilho. Sheet = mesmo diálogo, encostado embaixo no mobile.
export function Dialog({ aberto, onFechar, titulo, children, acoes, variante = "dialog" }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const tituloId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (aberto && !d.open) d.showModal();
    if (!aberto && d.open) d.close();
  }, [aberto]);

  return (
    <dialog ref={ref} className={cx(s.dialog, variante === "sheet" && s.sheet)} aria-labelledby={tituloId} onClose={onFechar}>
      <div className={s.dialogHead}>
        <h2 id={tituloId} className={s.dialogTitle}>{titulo}</h2>
        <IconButton label="Fechar" icon={<IconX />} onClick={onFechar} />
      </div>
      <div>{children}</div>
      {acoes ? <div className={s.dialogActions}>{acoes}</div> : null}
    </dialog>
  );
}
