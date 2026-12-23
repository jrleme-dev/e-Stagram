import type { ButtonHTMLAttributes } from "react";
import s from "./ui.module.css";
import { cx } from "./cx";
import { Spinner } from "./Spinner";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  loading?: boolean;
  block?: boolean;
};

// O rótulo permanece no layout durante o carregamento (visibility), então a largura não muda.
export function Button({ variant = "primary", loading, block, className, children, disabled, type = "button", ...rest }: Props) {
  return (
    <button
      type={type}
      className={cx(s.btn, s[variant], block && s.block, className)}
      data-ui={variant === "primary" ? "botao-primario" : undefined}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      <span className={s.btnInner}>{children}</span>
      {loading ? (
        <span className={s.btnSpin}>
          <Spinner />
        </span>
      ) : null}
    </button>
  );
}
