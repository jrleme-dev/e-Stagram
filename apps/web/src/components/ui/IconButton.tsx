import type { ButtonHTMLAttributes, ReactNode } from "react";
import s from "./ui.module.css";
import { cx } from "./cx";

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label" | "children"> & {
  /** Rótulo acessível obrigatório: botão só com ícone não tem texto visível. */
  label: string;
  icon: ReactNode;
  pressed?: boolean;
  /** primary: ação principal (salvar); danger: ação destrutiva (excluir). */
  variant?: "default" | "primary" | "danger";
};

export function IconButton({ label, icon, pressed, variant = "default", className, type = "button", ...rest }: Props) {
  return (
    <button type={type} aria-label={label} title={label} aria-pressed={pressed} className={cx(s.iconBtn, variant === "primary" && s.iconBtnPrimary, variant === "danger" && s.iconBtnDanger, className)} {...rest}>
      {icon}
    </button>
  );
}
