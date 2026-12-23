import Link from "next/link";
import { IconArrowRight, IconCalendar, IconStar } from "@/components/ui";
import type { AvisoAgenda } from "./aviso";
import { dataLonga, diaDaSemana } from "./tipos";
import s from "./agenda.module.css";

/** Post simples do sistema no feed Geral quando uma Agenda é publicada: o que foi publicado e o botão para abrir a edição. */
export function CartaoAvisoAgenda({ aviso }: { aviso: AvisoAgenda }) {
  const especial = aviso.tipo === "especial";
  const titulo = especial ? "Nova Agenda Especial" : "Nova Agenda Diária";
  const quando = `${diaDaSemana(aviso.data)}, ${dataLonga(aviso.data)}`;
  return (
    <section className={s.aviso} aria-label={titulo}>
      <span className={s.avisoIcone} aria-hidden="true">{especial ? <IconStar size={24} /> : <IconCalendar size={24} />}</span>
      <div className={s.avisoTexto} data-reserva-motivo="">
        <strong>{titulo}</strong>
        {/* Texto do banco: o React escapa; nunca vira HTML. */}
        <p>{especial ? `${aviso.titulo} · ${quando}` : `Foi publicada a Agenda de ${quando}.`}</p>
      </div>
      <Link href={`/agenda/${aviso.id}`} className={`${s.botao} ${s.primario} ${s.avisoBotao}`}>
        Abrir a Agenda <IconArrowRight size={20} />
      </Link>
    </section>
  );
}
