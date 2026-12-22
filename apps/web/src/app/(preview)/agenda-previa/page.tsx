import type { Metadata } from "next";
import { Cabecalho, EdicaoLeitura } from "@/features/agenda/Leitura";
import { Historico, PlacarPessoal, RegrasAgenda } from "@/features/agenda/Historico";
import type { Edicao, ResumoEdicao } from "@/features/agenda/tipos";
import s from "@/features/agenda/agenda.module.css";

export const metadata: Metadata = { title: "Prévia da Agenda" };

// Dados fictícios só para olhar o visual (rota de prévia: não existe em produção).
const NUCLEO = "https://nucleo.grupocriar.com.br/exemplo";
const diaria: Edicao = {
  id: "0b7d8f64-3c2a-4a0e-9d55-1f2d3c4b5a69", tipo: "diaria", data: "2026-12-22", titulo: "Agenda Diária", subtitulo: null, estado: "publicada", publicadaEm: null,
  blocos: [
    { secao: "hoje", tipo: "indicadores", conteudo: { itens: [{ rotulo: "Atendimentos hoje", valor: "142" }, { rotulo: "Pendências", valor: "7" }, { rotulo: "Meta do mês", valor: "68%" }] } },
    { secao: "hoje", tipo: "paragrafo", conteudo: { texto: "Bom dia, time. Hoje a prioridade é fechar as pendências abertas até o meio-dia." } },
    { secao: "hoje", tipo: "lista", conteudo: { itens: ["Reunião de alinhamento às 10h", "Treinamento de segurança às 15h"] } },
  ],
  itens: [
    { secao: "clipping", titulo: "Governo anuncia novo programa para o setor", fonte: "Portal Exemplo", resumo: "Resumo curto da matéria, com os pontos que interessam à equipe.", link: NUCLEO, destaque: true },
    { secao: "clipping", titulo: "Mercado reage a mudança nas regras", fonte: "Jornal Exemplo", resumo: "Outra notícia, sem destaque.", link: NUCLEO, destaque: false },
    { secao: "saude", titulo: "Cinco hábitos para dormir melhor", fonte: "Saúde em Dia", resumo: "Dicas simples para a rotina.", link: NUCLEO, destaque: false },
  ],
  quiz: { pergunta: "Qual é a capital do Brasil?", alternativas: ["Rio de Janeiro", "Brasília", "São Paulo", "Salvador"], resposta: null, correta: null, explicacao: null },
};
const especial: Edicao = {
  id: "1b7d8f64-3c2a-4a0e-9d55-1f2d3c4b5a69", tipo: "especial", data: "2026-12-22", titulo: "PL 8085/2026", subtitulo: "Análise do projeto e impactos para a empresa", estado: "publicada", publicadaEm: null,
  blocos: [
    { secao: "corpo", tipo: "titulo", conteudo: { texto: "O que muda", nivel: 2 } },
    { secao: "corpo", tipo: "paragrafo", conteudo: { texto: "O projeto altera as regras de prazo e de reporte para as operações reguladas." } },
    { secao: "corpo", tipo: "tabela", conteudo: { colunas: ["Item", "Hoje", "Proposta"], linhas: [["Prazo de reporte", "30 dias", "15 dias"], ["Multa", "Fixa", "Proporcional"]] } },
  ],
  itens: [], quiz: null,
};
const lista: ResumoEdicao[] = [
  { id: diaria.id, tipo: "diaria", data: "2026-12-22", titulo: "Agenda Diária", subtitulo: null, temQuiz: true, respondida: false },
  { id: especial.id, tipo: "especial", data: "2026-12-22", titulo: "PL 8085/2026", subtitulo: null, temQuiz: false, respondida: false },
  { id: "x2", tipo: "diaria", data: "2026-12-19", titulo: "Agenda Diária", subtitulo: null, temQuiz: true, respondida: true },
];

export default async function Previa({ searchParams }: PageProps<"/agenda-previa">) {
  const sp = await searchParams;
  const e = sp.tipo === "especial" ? especial : diaria;
  return (
    <main id="conteudo" style={{ maxWidth: 1180, margin: "0 auto", padding: "var(--space-4)" }}>
      <div className={s.pagina}>
        <Cabecalho edicao={e} />
        <div className={s.grade}>
          <div className={s.principal}><EdicaoLeitura edicao={e} /></div>
          <aside className={s.rail}>
            <Historico lista={lista} atualId={e.id} filtro="todas" base="/agenda-previa" />
            <PlacarPessoal respondidas={12} acertos={9} />
            <RegrasAgenda />
          </aside>
        </div>
      </div>
    </main>
  );
}
