import type { Metadata } from "next";
import { GradeTemasPrevia } from "./GradeTemasPrevia";

export const metadata: Metadata = { title: "Prévia dos temas de post" };

// Dados fictícios só para olhar o visual (rota de prévia: não existe em produção). Nada é lido nem gravado.
export default function TemasPostPrevia() {
  return <GradeTemasPrevia />;
}
