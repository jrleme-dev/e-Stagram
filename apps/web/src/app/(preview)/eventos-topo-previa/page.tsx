import Link from "next/link";
import type { Metadata } from "next";
import { FaixaEventosVisual } from "@/features/eventos/FaixaEventos";
import { selecionarFaixa } from "@/features/eventos/faixa";
import type { ResumoEvento } from "@/features/eventos/tipos";

export const metadata: Metadata = { title: "Prévia dos eventos no topo do feed" };

// Dados fictícios só para olhar o visual (rota de prévia: não existe em produção). "Agora" fixo, como no protótipo: 30/12/2026, 10h.
export const dynamic = "force-dynamic";
const AGORA = new Date("2026-12-30T13:00:00.000Z");
const em = (dias: number, hora: number) => new Date(Date.UTC(2026, 11, 30 + dias, hora + 3)).toISOString();

function evento(i: number, titulo: string, local: string, dias: number, hora: number, diaFim: number, horaFim: number, extra: Partial<ResumoEvento> = {}): ResumoEvento {
  const diaInteiro = extra.diaInteiro === true;
  return {
    id: `00000000-0000-4000-8000-00000000000${i}`, titulo, local, inicio: em(dias, hora), fim: em(diaFim, horaFim), terminaEm: diaInteiro ? em(diaFim + 1, 0) : em(diaFim, horaFim),
    diaInteiro, estado: "ativo", trecho: "", capaPath: null, postId: null, meuLembrete: { vespera: false, noDia: false },
    instanteVespera: em(dias - 1, 17), instanteNoDia: em(dias, diaInteiro ? 8 : hora - 1), ...extra,
  };
}

const CAFE = evento(1, "Café com a liderança", "Espaço Conexão", 0, 9, 0, 11);
const VARIOS = [
  CAFE,
  evento(2, "Encontro de fim de ano", "Terraço da sede", 0, 17, 0, 20),
  evento(3, "Corrida da virada", "Parque Municipal", 1, 8, 1, 10, { meuLembrete: { vespera: true, noDia: true } }),
  evento(4, "Conexão Criar 2027: um título bem longo para conferir o corte em duas linhas do cartão", "Auditório principal, bloco B, entrada pela rua lateral", 6, 14, 6, 17),
  evento(5, "Campanha solidária", "Recepção da sede", -9, 0, 1, 0, { diaInteiro: true }),
];
const CENARIOS: Record<string, { rotulo: string; itens: ResumoEvento[] }> = {
  varios: { rotulo: "Vários", itens: VARIOS },
  um: { rotulo: "Um evento", itens: [VARIOS[3]] },
  vencido: { rotulo: "Avisos vencidos", itens: [CAFE] },
  ativo: { rotulo: "Lembrete ativo após os avisos", itens: [{ ...CAFE, meuLembrete: { vespera: true, noDia: false } }] },
  nenhum: { rotulo: "Sem eventos", itens: [evento(8, "Fora da janela", "Sala 1", 15, 9, 15, 10)] },
};

export default async function EventosTopoPrevia({ searchParams }: PageProps<"/eventos-topo-previa">) {
  const { cenario } = await searchParams;
  const atual = typeof cenario === "string" && Object.hasOwn(CENARIOS, cenario) ? cenario : "varios";
  return (
    <div style={{ maxWidth: 680, margin: "0 auto", padding: "var(--space-4)", display: "grid", gap: "var(--space-4)" }}>
      <nav aria-label="Cenários" style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-3)" }}>
        {Object.entries(CENARIOS).map(([id, c]) => <Link key={id} href={`/eventos-topo-previa?cenario=${id}`} aria-current={id === atual ? "page" : undefined}>{c.rotulo}</Link>)}
      </nav>
      <FaixaEventosVisual key={atual} eventos={selecionarFaixa(CENARIOS[atual].itens, AGORA)} agora={AGORA} />
      <p>O feed continua aqui embaixo.</p>
    </div>
  );
}
