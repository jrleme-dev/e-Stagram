import { IconClock, IconPin } from "@/components/ui";
import { cx } from "@/components/ui/cx";
import { diaSP, mesCurtoSP, rotuloQuando, situacao, type EstadoEvento } from "./tipos";
import s from "./eventos.module.css";

type Base = { inicio: string; terminaEm: string; estado: EstadoEvento };

/** Quadro de data (dia grande e mês abreviado). Cancelado fica em vermelho semântico. */
export function TileData({ inicio, cancelado = false, tamanho = "normal" }: { inicio: string; cancelado?: boolean; tamanho?: "normal" | "grande" }) {
  return (
    <div className={cx(s.tile, tamanho === "grande" && s.tileGrande, cancelado && s.tileCancelado)} aria-hidden="true">
      <strong>{diaSP(inicio)}</strong>
      <span>{mesCurtoSP(inicio)}</span>
    </div>
  );
}

/** Selo de situação: o estado nunca depende só da cor (sempre há texto). `agora` vem de quem renderiza. */
export function SeloSituacao({ evento, agora }: { evento: Base; agora: Date }) {
  const sit = situacao(evento, agora);
  if (sit === "cancelado") return <span className={cx(s.selo, s.seloCancelado)}>Cancelado</span>;
  if (sit === "andamento") return <span className={cx(s.selo, s.seloAndamento)}>Em andamento</span>;
  if (sit === "encerrado") return <span className={cx(s.selo, s.seloNeutro)}>Encerrado</span>;
  return null;
}

export function MetaEvento({ inicio, fim, diaInteiro, local }: { inicio: string; fim: string | null; diaInteiro: boolean; local: string }) {
  return (
    <ul className={s.meta}>
      <li><IconClock size={20} style={{ width: 16, height: 16 }} /> {rotuloQuando({ inicio, fim, diaInteiro })}</li>
      <li><IconPin size={20} style={{ width: 16, height: 16 }} /> {local}</li>
    </ul>
  );
}
