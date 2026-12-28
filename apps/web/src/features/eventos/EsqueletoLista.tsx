import { Skeleton } from "@/components/ui";
import s from "./eventos.module.css";

/** Esqueleto da lista de Eventos, com as mesmas dimensões reservadas da página (sem salto de layout). */
export function EsqueletoLista() {
  return (
    <div className={s.pagina} role="status" aria-live="polite">
      <span className="sr-only">Carregando eventos…</span>
      <header className={s.cab}>
        <div style={{ display: "grid", gap: 8 }}>
          <h1 className={s.cabTitulo}>Eventos</h1>
          <Skeleton width={320} height={14} />
        </div>
      </header>
      <div className={s.barra}>
        <Skeleton width={190} height={44} radius={12} />
        <Skeleton width={290} height={44} radius={12} />
      </div>
      <div className={s.grade}>
        <div className={s.principal}>
          {[0, 1, 2].map((i) => (
            <div key={i} className={s.cartao} style={{ minHeight: 96 }}>
              <Skeleton width={60} height={67} radius={12} />
              <div style={{ display: "grid", gap: 8, flex: 1 }}>
                <Skeleton width="30%" height={12} />
                <Skeleton width="70%" height={16} />
                <Skeleton width="50%" height={12} />
              </div>
            </div>
          ))}
        </div>
        <aside className={s.rail} aria-hidden="true">
          <div className={s.painel}><Skeleton height={260} radius={12} /></div>
        </aside>
      </div>
    </div>
  );
}
