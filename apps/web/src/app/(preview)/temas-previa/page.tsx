import type { Metadata } from "next";
import { Button, Card, Logo } from "@/components/ui";
import { FaixaFestiva } from "@/features/festivos/FaixaFestiva";
import { ProvedorFestivo } from "@/features/festivos/ProvedorFestivo";
import { dataValida, SEM_EXCECOES } from "@/lib/festivos";

export const metadata: Metadata = { title: "Prévia dos temas festivos" };

// Rota de prévia (dados fictícios; só em dev ou PREVIEW_UI=1). ?data=AAAA-MM-DD simula o dia; o modo claro/escuro segue o sistema.
export default async function TemasPrevia({ searchParams }: PageProps<"/temas-previa">) {
  const sp = await searchParams;
  const d = Array.isArray(sp.data) ? sp.data[0] : sp.data;
  const hoje = dataValida(d) ? d : "2026-12-23";
  return (
    <ProvedorFestivo uid="previa" excecoes={SEM_EXCECOES} hojeFixo={hoje}>
      <main style={{ maxWidth: 720, margin: "0 auto", padding: "var(--space-5)", display: "grid", gap: "var(--space-4)" }}>
        <Logo size={36} />
        <FaixaFestiva />
        <Card>
          <p><strong>Marina Lopes</strong> · @marina · 5 min</p>
          <p>Bom dia, time! O café da manhã de hoje é no <a href="#" style={{ color: "var(--action-link)" }}>refeitório do 2º andar</a>.</p>
          <p style={{ color: "var(--accent-destaque)", fontWeight: 700 }}>Aba ativa e selo em destaque</p>
        </Card>
        <div style={{ display: "flex", gap: "var(--space-3)" }}><Button>Publicar</Button></div>
      </main>
    </ProvedorFestivo>
  );
}
