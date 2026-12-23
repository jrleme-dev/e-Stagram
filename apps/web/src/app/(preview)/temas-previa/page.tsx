import type { Metadata } from "next";
import { dataValida } from "@/lib/festivos";
import { GradePrevia } from "./GradePrevia";

export const metadata: Metadata = { title: "Prévia dos temas festivos" };

// Rota de prévia (dados fictícios; só em dev ou PREVIEW_UI=1). ?data=AAAA-MM-DD escolhe o dia inicial (padrão 23/12/2026).
// Cada painel (claro e escuro) é um iframe isolado com os componentes reais; nenhuma preferência real é lida ou gravada.
export default async function TemasPrevia({ searchParams }: PageProps<"/temas-previa">) {
  const sp = await searchParams;
  const d = Array.isArray(sp.data) ? sp.data[0] : sp.data;
  return <GradePrevia dataInicial={dataValida(d) ? d : "2026-12-23"} />;
}
