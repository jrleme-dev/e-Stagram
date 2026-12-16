"use client";

import { ErroTela } from "@/components/ui/ErroTela";

export default function Erro({ retry }: { error: Error; retry: () => void }) {
  return (
    <main id="conteudo" style={{ maxWidth: 960, margin: "0 auto", padding: "var(--space-6) var(--space-4)" }}>
      <ErroTela retry={retry} />
    </main>
  );
}
