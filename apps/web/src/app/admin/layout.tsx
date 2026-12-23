import type { ReactNode } from "react";
import { buscarExcecoesFestivas } from "@/features/festivos/acoes";
import { ProvedorFestivo } from "@/features/festivos/ProvedorFestivo";
import { ScriptFestivo } from "@/features/festivos/ScriptFestivo";
import { NavAdmin } from "@/features/governanca/NavAdmin";

// Navegação da área administrativa. Cada página confirma no banco que quem acessa é administrador com 2FA.
// O provedor do tema festivo fica aqui também: sem ele, "Desligar", "Criar data extra" e "Ver agora" não mudariam nada na própria tela.
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const excecoes = await buscarExcecoesFestivas();
  return (
    <ProvedorFestivo uid="" excecoes={excecoes}>
      <ScriptFestivo excecoes={excecoes} />
      <NavAdmin />
      {children}
    </ProvedorFestivo>
  );
}
