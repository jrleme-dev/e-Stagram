import type { ReactNode } from "react";
import { AppShell } from "@/components/shell/AppShell";
import { CartaoInstants } from "@/features/instants/CartaoInstants";
import { PainelSobre } from "@/features/feed/PainelSobre";
import { totalNaoLidas } from "@/features/mensagens/acoes";
import { contarNaoLidas } from "@/features/notificacoes/dados";
import { contarRecebidos } from "@/features/instants/dados";
import { buscarExcecoesFestivas } from "@/features/festivos/acoes";
import { ScriptFestivo } from "@/features/festivos/ScriptFestivo";
import { buscarBoletim } from "@/features/boletim/acoes";
import { PopupBoletim } from "@/features/boletim/PopupBoletim";
import { exigirMembro } from "@/lib/sessao";

// Área autenticada. O membro é confirmado no banco a cada requisição (o proxy só faz uma guarda otimista).
export default async function MembroLayout({ children }: { children: ReactNode }) {
  const eu = await exigirMembro();
  const [naoLidas, mensagensNaoLidas, instantsRecebidos, excecoes, boletim] = await Promise.all([contarNaoLidas().catch(() => 0), totalNaoLidas().catch(() => 0), contarRecebidos().catch(() => 0), buscarExcecoesFestivas(), buscarBoletim()]);
  return (
    <>
    <ScriptFestivo excecoes={excecoes} />
    <AppShell usuario={{ nome: eu.nome, usuario: eu.usuario }} admin={eu.papel === "admin"} naoLidas={naoLidas} mensagensNaoLidas={mensagensNaoLidas} instantsRecebidos={instantsRecebidos} atualizarNaoLidas festivos={{ uid: eu.id, excecoes }} painel={<PainelSobre />} painelFeed={<CartaoInstants n={instantsRecebidos} />}>
      {children}
      <PopupBoletim boletim={boletim} />
    </AppShell>
    </>
  );
}
