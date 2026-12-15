import { useId, type InputHTMLAttributes, type TextareaHTMLAttributes, type ReactNode } from "react";
import s from "./ui.module.css";
import { cx } from "./cx";
import { IconAlert } from "./icons";

type Comum = { label: string; hint?: string; error?: string; counter?: ReactNode };

function Wrapper({ id, label, hint, error, counter, children }: Comum & { id: string; children: ReactNode }) {
  return (
    <div className={s.field}>
      <label className={s.label} htmlFor={id}>{label}</label>
      {children}
      <div className={s.fieldRow}>
        <div>
          {error ? (
            <p className={s.error} id={`${id}-erro`}>
              <IconAlert size={20} style={{ width: 16, height: 16 }} /> {error}
            </p>
          ) : hint ? (
            <p className={s.hint} id={`${id}-dica`}>{hint}</p>
          ) : null}
        </div>
        {counter}
      </div>
    </div>
  );
}

const descr = (id: string, p: Comum) => (p.error ? `${id}-erro` : p.hint ? `${id}-dica` : undefined);

export function Input({ label, hint, error, counter, className, ...rest }: Comum & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <Wrapper id={id} label={label} hint={hint} error={error} counter={counter}>
      <input id={id} className={cx(s.control, className)} aria-invalid={error ? true : undefined} aria-describedby={descr(id, { label, hint, error })} {...rest} />
    </Wrapper>
  );
}

export function Textarea({ label, hint, error, counter, className, ...rest }: Comum & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return (
    <Wrapper id={id} label={label} hint={hint} error={error} counter={counter}>
      <textarea id={id} className={cx(s.control, className)} aria-invalid={error ? true : undefined} aria-describedby={descr(id, { label, hint, error })} {...rest} />
    </Wrapper>
  );
}
