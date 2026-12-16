import type { ReactNode } from "react";
import { NavAdmin } from "@/features/governanca/NavAdmin";

// Navegação da área administrativa. Cada página confirma no banco que quem acessa é administrador com 2FA.
export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <NavAdmin />
      {children}
    </>
  );
}
