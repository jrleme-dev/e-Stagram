import Link from "next/link";
import { IconCalendar, IconStar } from "@/components/ui";
import { edicoesDeHoje } from "./dados";
import { dataLonga, diaDaSemana, ROTULO_SECAO } from "./tipos";
import s from "./agenda.module.css";

// Cartão oficial no topo do feed: só a edição de hoje (horário de Brasília), sem curtida, comentário nem compartilhamento.
// Falha de consulta ou dia sem edição: o cartão simplesmente não aparece.
export async function CartaoAgenda() {
  const lista = await edicoesDeHoje().catch(() => []);
  if (lista.length === 0) return null;
  return (
    <>
      {lista.map((e) => {
        const especial = e.tipo === "especial";
        return (
          <section key={e.id} className={s.feedCartao} data-destaque="" aria-label={especial ? "Agenda Especial de hoje" : "Agenda de hoje"}>
            <div className={s.feedMeta} data-reserva-motivo="">
              <span className={s.feedOrigem}>{especial ? <IconStar size={20} /> : <IconCalendar size={20} />}</span>
              <div>
                <strong>{especial ? "Agenda Especial" : "Agenda de hoje"}</strong>
                <small>Núcleo · Grupo Criar · {diaDaSemana(e.data)}, {dataLonga(e.data)}</small>
              </div>
              {especial ? <span className={`${s.selo} ${s.seloEspecial}`}>Especial</span> : null}
            </div>
            <div className={s.feedPrevia}>
              <h2>{e.titulo}</h2>
              {e.subtitulo ? <p>{e.subtitulo}</p> : null}
              {e.secoes.length > 0 ? (
                <ul className={s.feedSecoes} aria-label="Seções da edição">
                  {e.secoes.map((x) => <li key={x}>{x === "quiz" ? ROTULO_SECAO.quiz : x === "clipping" ? "Clipping" : x === "saude" ? "Saúde e bem-estar" : ROTULO_SECAO.hoje}</li>)}
                </ul>
              ) : null}
              <Link href={`/agenda/${e.id}`} className={`${s.botao} ${s.primario}`}>Ler edição</Link>
            </div>
          </section>
        );
      })}
    </>
  );
}
