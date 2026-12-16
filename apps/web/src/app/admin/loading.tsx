import { Skeleton } from "@/components/ui";

// Carregamento da área administrativa: esqueleto de lista, com aviso para leitores de tela.
export default function Carregando() {
  return (
    <main id="conteudo" style={{ maxWidth: 960, margin: "0 auto", padding: "var(--space-6) var(--space-4)", display: "grid", gap: "var(--space-3)" }} aria-busy="true">
      <span className="sr-only" role="status">Carregando…</span>
      <Skeleton width="30%" height={24} />
      {[0, 1, 2].map((i) => <Skeleton key={i} height={88} radius={12} />)}
    </main>
  );
}
