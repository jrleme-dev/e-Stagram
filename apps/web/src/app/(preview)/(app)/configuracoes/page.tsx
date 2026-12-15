import type { Metadata } from "next";
import { Card } from "@/components/ui";
import { ThemeSelect } from "@/components/shell/ThemeSelect";

export const metadata: Metadata = { title: "Preferências" };

export default function ConfiguracoesPage() {
  return (
    <Card>
      <h1 style={{ fontSize: "var(--text-heading-lg-size)", lineHeight: "var(--text-heading-lg-line)", fontWeight: 700, marginBottom: "var(--space-4)" }}>
        Preferências
      </h1>
      <section aria-labelledby="aparencia">
        <h2 id="aparencia" style={{ fontSize: "var(--text-heading-md-size)", fontWeight: 600, marginBottom: "var(--space-3)" }}>Aparência</h2>
        <ThemeSelect />
      </section>
    </Card>
  );
}
