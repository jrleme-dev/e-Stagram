import Link from "next/link";
import type { Metadata } from "next";
import { Cabecalho, EdicaoLeitura } from "@/features/agenda/Leitura";
import { Historico, PlacarPessoal, RegrasAgenda } from "@/features/agenda/Historico";
import type { Edicao, ResumoEdicao } from "@/features/agenda/tipos";
import { NovaEdicao, ResultadoDaLeitura } from "@/features/agenda/NovaEdicao";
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
    { secao: "clipping", titulo: "Como os simuladores ajudam na formação de condutores", fonte: "Portal Exemplo", resumo: "Treinos com chuva e baixa visibilidade permitem praticar decisões antes das aulas de rua.", link: NUCLEO, destaque: true },
    { secao: "clipping", titulo: "Novos materiais para as turmas de janeiro", fonte: "Jornal Exemplo", resumo: "As primeiras aulas terão exercícios de revisão e exemplos comentados.", link: NUCLEO, destaque: false },
    { secao: "saude", titulo: "Cinco hábitos para dormir melhor", fonte: "Saúde em Dia", resumo: "Dicas simples para a rotina.", link: NUCLEO, destaque: false },
  ],
  quiz: { pergunta: "Qual é a capital do Brasil?", alternativas: ["Rio de Janeiro", "Brasília", "São Paulo", "Salvador"], resposta: null, correta: null, explicacao: null },
};
const especial: Edicao = {
  id: "1b7d8f64-3c2a-4a0e-9d55-1f2d3c4b5a69", tipo: "especial", data: "2026-12-22", titulo: "Atualização dos prazos", subtitulo: "Exemplo de tabela comparativa para a equipe", estado: "publicada", publicadaEm: null,
  blocos: [
    { secao: "corpo", tipo: "titulo", conteudo: { texto: "O que muda", nivel: 2 } },
    { secao: "corpo", tipo: "paragrafo", conteudo: { texto: "O projeto altera as regras de prazo e de reporte para as operações reguladas." } },
    { secao: "corpo", tipo: "tabela", conteudo: { colunas: ["Item", "Hoje", "Proposta"], linhas: [["Prazo de reporte", "30 dias", "15 dias"], ["Multa", "Fixa", "Proporcional"]] } },
  ],
  itens: [], quiz: null,
};
const lista: ResumoEdicao[] = [
  { id: diaria.id, tipo: "diaria", data: "2026-12-22", titulo: "Agenda Diária", subtitulo: null, temQuiz: true, respondida: false },
  { id: especial.id, tipo: "especial", data: "2026-12-22", titulo: "Atualização dos prazos", subtitulo: null, temQuiz: false, respondida: false },
  { id: "x2", tipo: "diaria", data: "2026-12-19", titulo: "Agenda Diária", subtitulo: null, temQuiz: true, respondida: true },
];

export default async function Previa({ searchParams }: PageProps<"/agenda-previa">) {
  const sp = await searchParams;
  const filtro = sp.tipo === "especial" || sp.tipo === "diaria" ? sp.tipo : "todas";
  const anterior: Edicao = {
    ...diaria, id: "x2", data: "2026-12-19",
    quiz: diaria.quiz ? {
      ...diaria.quiz,
      resposta: { escolhida: 0, correta: 1, acertou: false, explicacao: "Brasília é a capital federal desde 1960." },
    } : null,
  };
  const e = filtro === "especial" || (filtro === "todas" && sp.edicao === especial.id)
    ? especial : sp.edicao === anterior.id ? anterior : diaria;
  if (sp.vista === "nova" || sp.vista === "leitura") {
    return (
      <main id="conteudo" style={{ maxWidth: 640, margin: "0 auto", padding: "var(--space-4)" }}>
        {sp.vista === "nova" ? <NovaEdicao previa /> : (
          <ResultadoDaLeitura previa
            lido={{
              ok: true, id: "x", gravou: true,
              resumo: { paginas: 3, noticias: 28, saude: 1, outros: 0, destaques: 2, links: 29, paragrafos: 2, blocos: 0, quiz: true, gabarito: true, imagensIgnoradas: 4 },
              alertas: [
                { nivel: "atencao", texto: "A seção Hoje tem um número em destaque dentro de imagem («Número de chamados atendidos»). Preencha em Indicadores o valor que aparece na imagem." },
                { nivel: "atencao", texto: "Hífen de quebra de linha incerto em: «quarta-feira», «ex-portações». Confira se o hífen existe na palavra." },
                { nivel: "info", texto: "1 notícia sem fonte reconhecida (o título não termina em \"– Portal …\"). Preencha a fonte, se houver." },
              ],
            }}
          />
        )}
      </main>
    );
  }
  return (
    <main id="conteudo" style={{ maxWidth: 1248, margin: "0 auto", padding: "var(--space-4)" }}>
      <div className={s.pagina}>
        <Cabecalho edicao={e} acoes={<>
          <a className={s.botao} href="#historico">Edições</a>
          <Link className={`${s.botao} ${s.primario}`} href="/agenda-previa?vista=nova">Nova edição</Link>
        </>} />
        <div className={s.grade}>
          <div className={s.principal}><EdicaoLeitura edicao={e} previa={!e.quiz?.resposta} /></div>
          <aside className={s.rail}>
            <Historico lista={lista} atualId={e.id} filtro={filtro} base="/agenda-previa" previa />
            <PlacarPessoal respondidas={12} acertos={9} />
            <RegrasAgenda />
          </aside>
        </div>
      </div>
    </main>
  );
}
