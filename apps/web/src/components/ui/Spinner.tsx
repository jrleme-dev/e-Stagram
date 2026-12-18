import s from "./ui.module.css";

/**
 * Indicador de carregamento: trilho fechado e um arco que gira. A rotação é do próprio SVG (SMIL), por isso não
 * depende do CSS: a regra global de "reduzir movimento" zera animações de CSS e o anel ficava parado.
 */
export function Spinner({ label }: { label?: string }) {
  return (
    <span role={label ? "status" : undefined} aria-label={label} className={s.spinner} aria-hidden={label ? undefined : true}>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" focusable="false">
        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.28" strokeWidth="3" />
        <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
          <animateTransform attributeName="transform" type="rotate" from="0 12 12" to="360 12 12" dur="0.8s" repeatCount="indefinite" />
        </path>
      </svg>
    </span>
  );
}
