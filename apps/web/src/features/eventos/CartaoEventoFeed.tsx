import Link from "next/link";
import { IconArrowRight } from "@/components/ui";
import type { MidiaView } from "@/features/feed/tipos";
import { LembrarMe } from "./LembrarMe";
import { MetaEvento, SeloSituacao, TileData } from "./Pecas";
import { situacao, type EventoNoFeed } from "./tipos";
import s from "./eventos.module.css";

/** O banco entrega só os primeiros 200 caracteres da descrição: se veio cheio, corta na última palavra e marca com "…". */
function trechoLegivel(t: string): string {
  if (Array.from(t).length < 200) return t;
  const corte = t.lastIndexOf(" ");
  return `${(corte > 120 ? t.slice(0, corte) : t).trimEnd()}…`;
}

/** Cartão do anúncio de evento dentro do feed Geral. Sem totais: só a data, o local e "Lembrar-me". */
export function CartaoEventoFeed({ evento: e, capa, plano = false }: { evento: EventoNoFeed; capa?: MidiaView; plano?: boolean }) {
  const agora = new Date();
  const sit = situacao(e, agora);
  const bloqueado = sit === "cancelado" ? "cancelado" : sit === "encerrado" ? "encerrado" : null;
  return (
    <section className={plano ? `${s.feedEvento} ${s.feedEventoPlano}` : s.feedEvento} data-destaque={plano ? undefined : ""} aria-label={`Evento: ${e.titulo}`}>
      <div data-reserva-motivo="">
        <span className={s.selo}>Evento da empresa</span>
      </div>
      {capa?.url ? (
        // eslint-disable-next-line @next/next/no-img-element -- URL assinada do Storage, já redimensionada no envio
        <img className={s.capa} src={capa.url} alt={capa.alt ?? ""} width={capa.largura} height={capa.altura} loading="lazy" decoding="async" referrerPolicy="no-referrer" />
      ) : null}
      <div className={s.feedLinha}>
        <TileData inicio={e.inicio} cancelado={sit === "cancelado"} />
        <div className={s.cartaoCorpo}>
          <h3 className={s.feedTitulo}><Link href={`/eventos/${e.id}`}>{e.titulo}</Link></h3>
          <SeloSituacao evento={e} agora={agora} />
          <MetaEvento inicio={e.inicio} fim={e.fim} diaInteiro={e.diaInteiro} local={e.local} />
        </div>
      </div>
      {e.trecho ? <p className={s.feedTrecho}>{trechoLegivel(e.trecho)}</p> : null}
      <div className={s.acoes}>
        <Link href={`/eventos/${e.id}`} className={s.botao}>Ver evento <IconArrowRight size={20} /></Link>
        <LembrarMe
          eventoId={e.id} titulo={e.titulo} diaInteiro={e.diaInteiro} instanteVespera={e.instanteVespera} instanteNoDia={e.instanteNoDia}
          inicial={e.meuLembrete} bloqueado={bloqueado}
        />
      </div>
    </section>
  );
}
