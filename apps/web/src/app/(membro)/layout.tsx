import type { ReactNode } from "react";
import { AppShell } from "@/components/shell/AppShell";
import { PainelSobre } from "@/features/feed/PainelSobre";
import { totalNaoLidas } from "@/features/mensagens/acoes";
import { contarNaoLidas } from "@/features/notificacoes/dados";
import { exigirMembro } from "@/lib/sessao";

// Área autenticada. O membro é confirmado no banco a cada requisição (o proxy só faz uma guarda otimista).
export default async function MembroLayout({ children }: { children: ReactNode }) {
  const eu = await exigirMembro();
  const [naoLidas, mensagensNaoLidas] = await Promise.all([contarNaoLidas().catch(() => 0), totalNaoLidas().catch(() => 0)]);
  return (
    <AppShell usuario={{ nome: eu.nome, usuario: eu.usuario }} admin={eu.papel === "admin"} naoLidas={naoLidas} mensagensNaoLidas={mensagensNaoLidas} atualizarNaoLidas painel={<PainelSobre />}>
      {children}
    </AppShell>
  );
}
