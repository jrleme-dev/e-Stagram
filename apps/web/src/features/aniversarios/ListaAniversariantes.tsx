import { ErrorState } from "@/components/ui";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { aniversarioDoPerfil, aniversariantesDoMes } from "./dados";
import { MesAniversarios } from "./MesAniversarios";
import { mesVizinho, textoMesAno } from "./tipos";

/** Hoje (ano, mês) no horário de Brasília, o mesmo fuso do banco (`private.agenda_hoje`). */
export function hojeBrasilia(agora = new Date()): { ano: number; mes: number; dia: number } {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(agora).split("-");
  return { ano: Number(p[0]), mes: Number(p[1]), dia: Number(p[2]) };
}

const href = (m: { ano: number; mes: number } | null) => (m ? `/aniversarios?mes=${textoMesAno(m.ano, m.mes)}` : null);

/**
 * Aniversariantes do mês. Os dados vêm só da projeção que o banco autoriza (a própria pessoa e seguidores mútuos); o cliente não
 * recebe nem filtra nada além disso. Falta de permissão e data não informada são indistinguíveis de propósito.
 */
export async function ListaAniversariantes({ ano, mes, perfilId }: { ano: number; mes: number; perfilId: string }) {
  const supabase = await criarClienteServidor();
  const [lista, minhaData] = await Promise.all([aniversariantesDoMes(ano, mes), aniversarioDoPerfil(supabase, perfilId)]);
  if (lista === null) return <ErrorState titulo="Não foi possível carregar os aniversariantes" texto="Atualize a página em instantes." />;
  const hoje = hojeBrasilia();
  const ehAtual = hoje.ano === ano && hoje.mes === mes;
  return (
    <MesAniversarios
      key={`${ano}-${mes}`} ano={ano} mes={mes} hoje={hoje} lista={lista} minhaData={minhaData}
      hrefAnterior={href(mesVizinho({ ano, mes }, -1))} hrefProximo={href(mesVizinho({ ano, mes }, 1))} hrefMesAtual={ehAtual ? null : "/aniversarios"}
    />
  );
}
