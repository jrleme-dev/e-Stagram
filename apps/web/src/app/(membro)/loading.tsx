import { Card, Skeleton } from "@/components/ui";

// Estado de carregamento das telas autenticadas: esqueleto no lugar dos posts, com aviso para leitores de tela.
export default function Carregando() {
  return (
    <div role="status" aria-live="polite" style={{ display: "grid", gap: "var(--space-3)" }}>
      <span className="sr-only">Carregando…</span>
      {[0, 1, 2].map((i) => (
        <Card key={i}>
          <div style={{ display: "grid", gap: "var(--space-3)", padding: "var(--space-4)" }}>
            <div style={{ display: "flex", gap: "var(--space-3)", alignItems: "center" }}>
              <Skeleton width={40} height={40} radius={999} />
              <div style={{ display: "grid", gap: 6, flex: 1 }}>
                <Skeleton width="40%" height={14} />
                <Skeleton width="25%" height={12} />
              </div>
            </div>
            <Skeleton height={14} />
            <Skeleton width="80%" height={14} />
          </div>
        </Card>
      ))}
    </div>
  );
}
