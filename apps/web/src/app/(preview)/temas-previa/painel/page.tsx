import type { Metadata } from "next";
import { IDS_FESTIVOS } from "@e-stagram/design-tokens/festivos.generated";
import { PainelPrevia, type EstadoBotao } from "./PainelPrevia";

export const metadata: Metadata = { title: "Painel da prévia dos temas", robots: { index: false } };

const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const BOTOES: EstadoBotao[] = ["ativo", "desabilitado", "carregando", "confirmacao", "destrutivo"];

// Painel isolado (um por iframe) da prévia /temas-previa. Dados fictícios; nada é gravado; só em dev ou PREVIEW_UI=1.
export default async function Painel({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const tema = um(sp.tema) ?? "padrao";
  const botao = um(sp.botao) as EstadoBotao;
  return (
    <PainelPrevia
      tema={tema === "padrao" || IDS_FESTIVOS.includes(tema) ? tema : "padrao"}
      modo={um(sp.modo) === "escuro" ? "escuro" : "claro"}
      tela={um(sp.tela) === "login" ? "login" : "feed"}
      etapa={um(sp.etapa) === "1" ? "1" : "2"}
      deco={um(sp.deco) !== "0"}
      quieto={um(sp.quieto) === "1"}
      botao={BOTOES.includes(botao) ? botao : "ativo"}
      replay={um(sp.replay) ?? "0"}
    />
  );
}
