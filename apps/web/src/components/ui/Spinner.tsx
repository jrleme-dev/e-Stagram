import s from "./ui.module.css";

export function Spinner({ label }: { label?: string }) {
  return (
    <span role={label ? "status" : undefined} aria-label={label} className={s.spinner} aria-hidden={label ? undefined : true} />
  );
}
