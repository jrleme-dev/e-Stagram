import type { ReactNode } from "react";
import s from "./ui.module.css";
import { IconAlert, IconInfo, IconWifiOff } from "./icons";

export function EmptyState({ titulo, texto, acao, icone }: { titulo: string; texto?: string; acao?: ReactNode; icone?: ReactNode }) {
  return (
    <div className={s.state}>
      <span className={s.stateIcon}>{icone ?? <IconInfo />}</span>
      <h2 className={s.stateTitle}>{titulo}</h2>
      {texto ? <p className={s.stateText}>{texto}</p> : null}
      {acao}
    </div>
  );
}

/** Erro recuperável: mensagem no contexto, sem detalhes internos (SQL, token, stack). */
export function ErrorState({ titulo = "Não foi possível carregar", texto = "Tente novamente em instantes.", acao }: { titulo?: string; texto?: string; acao?: ReactNode }) {
  return (
    <div className={s.state} role="alert">
      <span className={s.stateIcon}><IconAlert /></span>
      <h2 className={s.stateTitle}>{titulo}</h2>
      <p className={s.stateText}>{texto}</p>
      {acao}
    </div>
  );
}

type Tom = "info" | "offline" | "warning";
export function Banner({ tom = "info", children }: { tom?: Tom; children: ReactNode }) {
  const icone = tom === "offline" ? <IconWifiOff size={20} /> : tom === "warning" ? <IconAlert size={20} /> : <IconInfo size={20} />;
  return (
    <div className={s.banner} role={tom === "info" ? "status" : "alert"}>
      {icone}
      <div>{children}</div>
    </div>
  );
}
