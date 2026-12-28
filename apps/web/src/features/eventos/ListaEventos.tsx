import Link from "next/link";
import { ErrorState, IconBell, IconPlus } from "@/components/ui";
import { cx } from "@/components/ui/cx";
import { listarEventos, meusLembretes, souOrganizador, urlsDeCapas } from "./dados";
import { ListaFiltravel } from "./ListaFiltravel";
import { TentarDeNovo } from "./TentarDeNovo";
import { rotuloInstante, type AbaEventos } from "./tipos";
import s from "./eventos.module.css";

export function abaDaUrl(bruto: string | string[] | undefined): AbaEventos {
  const v = Array.isArray(bruto) ? bruto[0] : bruto;
  return v === "passados" ? "passados" : "proximos";
}

/** Página de Eventos: abas Próximos/Passados, destaque do próximo evento e rail com "Meus lembretes". */
export async function ListaEventos({ aba }: { aba: AbaEventos }) {
  const [lista, meus, organizador] = await Promise.all([
    listarEventos(aba).catch(() => null),
    meusLembretes().catch(() => []),
    souOrganizador(),
  ]);
  if (!lista) return <ErrorState titulo="Não foi possível carregar os eventos" texto="Confira a conexão e tente de novo." acao={<TentarDeNovo />} />;

  const capas = Object.fromEntries(await urlsDeCapas(lista.map((e) => e.capaPath)));
  const rail = (
    <>
      <section className={s.painel} aria-labelledby="meus-lembretes">
        <h2 id="meus-lembretes">Meus lembretes</h2>
        {meus.length === 0 ? (
          <p>Você ainda não marcou nenhum lembrete.</p>
        ) : (
          <ul className={s.meusLista}>
            {meus.slice(0, 8).map((m) => (
              <li key={m.eventoId}>
                <Link href={`/eventos/${m.eventoId}`}>
                  <strong>{m.titulo}</strong>
                  <small>
                    <IconBell size={20} style={{ width: 12, height: 12, verticalAlign: "-1px" }} />{" "}
                    {m.lembrete.vespera ? "Véspera" : ""}{m.lembrete.vespera && m.lembrete.noDia ? " e " : ""}{m.lembrete.noDia ? "No dia" : ""}
                    {" · "}{rotuloInstante(m.lembrete.vespera ? m.instanteVespera : m.instanteNoDia)}
                  </small>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className={s.painel} aria-labelledby="como-funciona">
        <h2 id="como-funciona">Como funcionam os lembretes</h2>
        <p>Na véspera, avisamos às 17h. No dia, uma hora antes (eventos de dia inteiro, às 8h).</p>
        <p>O aviso chega no sino e, se você ligou, no celular. Ninguém vê quem marcou lembrete.</p>
      </section>
    </>
  );
  const abas = (
    <nav className={s.segmento} aria-label="Período">
      <Link href="/eventos" aria-current={aba === "proximos" ? "page" : undefined}>Próximos</Link>
      <Link href="/eventos?aba=passados" aria-current={aba === "passados" ? "page" : undefined}>Passados</Link>
    </nav>
  );

  return (
    <div className={s.pagina}>
      <header className={s.cab}>
        <div>
          <h1 className={s.cabTitulo}>Eventos</h1>
          <p className={s.cabTexto}>Os eventos da empresa num só lugar. Toque em “Lembrar-me” para ser avisado.</p>
        </div>
        {organizador ? <Link href="/eventos/novo" className={cx(s.botao, s.primario)}><IconPlus size={20} /> Novo evento</Link> : null}
      </header>

      <ListaFiltravel key={aba} itens={lista} capas={capas} agoraIso={new Date().toISOString()} aba={aba} abas={abas} rail={rail} />
    </div>
  );
}
