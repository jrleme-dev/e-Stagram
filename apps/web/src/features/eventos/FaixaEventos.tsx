import Link from "next/link";
import { IconClock, IconPin } from "@/components/ui";
import { cx } from "@/components/ui/cx";
import { listarEventos } from "./dados";
import { horarioCurto, proximidade, selecionarFaixa, type EventoNaFaixa } from "./faixa";
import { LembrarMe } from "./LembrarMe";
import { TileData } from "./Pecas";
import { dataCurtaSP, diaSemanaSP } from "./tipos";
import { TrilhoEventos } from "./TrilhoEventos";
import s from "./faixa.module.css";

/**
 * "Próximos eventos" no topo do feed (ticket 70), igual nas abas Geral e Seguindo. Um único instante de referência por abertura.
 * Falha na consulta ou nada nos próximos dias: não renderiza nada, e o feed segue normal.
 */
export async function FaixaEventos() {
  const agora = new Date();
  const eventos = await listarEventos("proximos").catch(() => []);
  return <FaixaEventosVisual eventos={selecionarFaixa(eventos, agora)} agora={agora} />;
}

export function FaixaEventosVisual({ eventos, agora }: { eventos: EventoNaFaixa[]; agora: Date }) {
  if (eventos.length === 0) return null;
  return (
    <TrilhoEventos total={eventos.length}>
      {eventos.map((e) => <CartaoFaixa key={e.id} evento={e} agora={agora} unico={eventos.length === 1} />)}
    </TrilhoEventos>
  );
}

const CLASSE_SELO = { agora: s.seloAgora, hoje: undefined, amanha: s.seloAmanha, dias: undefined } as const;

function CartaoFaixa({ evento: e, agora, unico }: { evento: EventoNaFaixa; agora: Date; unico: boolean }) {
  const p = proximidade(e.inicio, agora);
  return (
    <li className={cx(s.cartao, unico && s.unico)}>
      <TileData inicio={e.inicio} />
      <div className={s.corpo}>
        <span className={cx(s.selo, CLASSE_SELO[p.tipo])}>{p.rotulo}</span>
        <h3 className={s.titulo}><Link href={`/eventos/${e.id}`}>{e.titulo}</Link></h3>
      </div>
      <ul className={s.meta}>
        <li>
          <IconClock size={20} />
          <span><span className="sr-only">{diaSemanaSP(e.inicio)}, {dataCurtaSP(e.inicio)}, </span>{horarioCurto(e)}</span>
        </li>
        <li><IconPin size={20} /><span className={s.local}>{e.local}</span></li>
      </ul>
      <div className={s.lembrar}>
        <LembrarMe
          eventoId={e.id} titulo={e.titulo} diaInteiro={e.diaInteiro} instanteVespera={e.instanteVespera} instanteNoDia={e.instanteNoDia}
          inicial={e.meuLembrete} referencia={agora.toISOString()} discreto larga ocultarSemOpcao
        />
      </div>
    </li>
  );
}
