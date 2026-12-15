import type { ReactNode } from "react";
import { AppShell } from "@/components/shell/AppShell";
import { PainelContextual } from "@/features/feed/PainelContextual";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <AppShell usuario={{ nome: "Júlia Matos" }} naoLidas={3} painel={<PainelContextual />}>
      {children}
    </AppShell>
  );
}
