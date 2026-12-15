import type { ReactNode } from "react";
import s from "./ui.module.css";
import { cx } from "./cx";

type Tom = "neutral" | "info" | "success" | "warning" | "error";
const TOM: Record<Tom, string> = { neutral: s.neutral, info: s.info, success: s.success, warning: s.warning, error: s.errorTone };

// Estado sempre com texto; a cor reforça, não carrega sozinha o significado.
export function Badge({ tom = "neutral", children }: { tom?: Tom; children: ReactNode }) {
  return <span className={cx(s.badge, TOM[tom])}>{children}</span>;
}

/** Contador de notificações: limite visual 99+ e rótulo acessível com a contagem. */
export function CountBadge({ n, rotulo }: { n: number; rotulo: string }) {
  if (n <= 0) return null;
  const texto = n > 99 ? "99+" : String(n);
  return (
    <span className={cx(s.badge, s.count)}>
      <span aria-hidden="true">{texto}</span>
      <span className="sr-only">{`${n} ${rotulo}`}</span>
    </span>
  );
}
