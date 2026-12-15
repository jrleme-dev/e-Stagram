import type { ReactNode } from "react";
import { AppShell } from "@/components/shell/AppShell";
import { PainelSobre } from "@/features/feed/PainelSobre";
import { exigirMembro } from "@/lib/sessao";

// Área autenticada. O membro é confirmado no banco a cada requisição (o proxy só faz uma guarda otimista).
export default async function MembroLayout({ children }: { children: ReactNode }) {
  const eu = await exigirMembro();
  return (
    <AppShell usuario={{ nome: eu.nome }} admin={eu.papel === "admin"} painel={<PainelSobre />}>
      {children}
    </AppShell>
  );
}
