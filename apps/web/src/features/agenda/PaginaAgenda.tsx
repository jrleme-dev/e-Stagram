import Link from "next/link";
import { ErrorState, IconCalendar, IconPencil } from "@/components/ui";
import { edicaoPadrao, ehTipo, type Edicao, type ResumoEdicao } from "./tipos";
import { Cabecalho, EdicaoLeitura } from "./Leitura";
import { Historico, PlacarPessoal, RegrasAgenda } from "./Historico";
import { listarEdicoes, meuPlacar, obterEdicao, souEditor } from "./dados";
import s from "./agenda.module.css";

type Filtro = "todas" | "diaria" | "especial";

export function filtroDaUrl(bruto: string | string[] | undefined): Filtro {
  const v = Array.isArray(bruto) ? bruto[0] : bruto;
  return ehTipo(v) ? v : "todas";
}

/** Página da Agenda: cabeçalho, leitura e histórico. `id` ausente = edição mais nova. Cada parte falha sozinha. */
export async function PaginaAgenda({ id, filtro }: { id?: string; filtro: Filtro }) {
  const [lista, editor, placar] = await Promise.all([
    listarEdicoes().catch(() => null),
    souEditor(),
    meuPlacar().catch(() => null),
  ]);
  if (!lista) {
    return <ErrorState titulo="Não foi possível carregar a Agenda" texto="Atualize a página em instantes." />;
  }

  const acoesEditor = editor ? (
    <Link href="/agenda/editor" className={`${s.botao} ${s.primario}`}><IconPencil size={20} /> Gerenciar</Link>
  ) : null;

  let atual: Edicao | null = null;
  let indisponivel = false;
  const alvo: ResumoEdicao | null = id ? (lista.find((e) => e.id === id) ?? null) : edicaoPadrao(lista);
  if (id && !alvo) indisponivel = true;
  if (alvo) {
    try {
      atual = await obterEdicao(alvo.id);
      if (!atual) indisponivel = true;
    } catch {
      return <ErrorState titulo="Não foi possível carregar esta edição" texto="Atualize a página em instantes." />;
    }
  }

  const base = id ? `/agenda/${id}` : "/agenda";
  const rail = (
    <aside className={s.rail} aria-label="Histórico e resumo">
      <Historico lista={lista} atualId={atual?.id ?? null} filtro={filtro} base={base} />
      {placar ? <PlacarPessoal respondidas={placar.respondidas} acertos={placar.acertos} /> : null}
      <RegrasAgenda />
    </aside>
  );

  if (!atual) {
    return (
      <div className={s.pagina}>
        <div className={s.grade}>
          <div className={s.principal}>
            <div className={s.vazio}>
              <IconCalendar size={24} />
              <h2>{indisponivel ? "Esta edição não está mais disponível" : "Nenhuma edição disponível"}</h2>
              <p>
                {indisponivel
                  ? "As edições ficam disponíveis por 30 dias. Veja as outras edições ao lado."
                  : editor ? "Ainda não há edição nos últimos 30 dias. Use Gerenciar para publicar a de hoje." : "Quando a próxima edição for publicada, ela aparece aqui e no seu início."}
              </p>
              {acoesEditor}
            </div>
          </div>
          {rail}
        </div>
      </div>
    );
  }

  return (
    <div className={s.pagina}>
      <Cabecalho
        edicao={atual}
        acoes={
          <>
            <a href="#historico" className={s.botao}>Edições</a>
            {acoesEditor}
          </>
        }
      />
      <div className={s.grade}>
        <div className={s.principal}><EdicaoLeitura edicao={atual} /></div>
        {rail}
      </div>
    </div>
  );
}

