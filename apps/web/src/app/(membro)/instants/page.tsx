import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, ErrorState } from "@/components/ui";
import { BotaoSilenciar } from "@/features/instants/BotaoSilenciar";
import { listarEnviados, listarRecebidos, listarSilenciados } from "@/features/instants/dados";
import { emojiDaReacao, rotuloDaReacao } from "@/features/instants/tipos";
import s from "@/features/instants/instants.module.css";
import { exigirMembro } from "@/lib/sessao";

export const metadata: Metadata = { title: "Instants" };

export default async function InstantsPage() {
  await exigirMembro({ proxima: "/instants" });
  const [recebidos, enviados, silenciados] = await Promise.all([listarRecebidos().catch(() => null), listarEnviados().catch(() => null), listarSilenciados().catch(() => null)]);
  if (!recebidos || !enviados || !silenciados) return <ErrorState titulo="Não foi possível carregar os Instants" texto="Atualize a página em instantes." />;

  return (
    <div className={s.coluna}>
      <h1 className={s.titulo}>Instants</h1>
      <div className={s.acoes}>
        <Link href="/instants/novo" className={s.linkBotao}>Enviar um Instant</Link>
      </div>

      <h2 className={s.subtitulo}>Para você</h2>
      {recebidos.length === 0 ? (
        <EmptyState titulo="Nenhum Instant esperando" texto="Quando alguém que você segue (e que segue você) enviar um, ele aparece aqui por 24 horas." />
      ) : (
        <ul className={s.lista}>
          {recebidos.map((i) => (
            <li key={i.id} className={s.item}>
              {/* prefetch desligado: abrir um Instant nunca pode acontecer por pré-carregamento. */}
              <div className={s.itemLinha}>
                <Link href={`/instants/ver/${i.id}`} prefetch={false} className={s.itemLink}>
                  <span>
                    <strong>{i.autorNome}</strong> <span className={s.meta}>@{i.autorUsuario}</span>
                  </span>
                  <span className={s.meta}>{i.quando}</span>
                </Link>
                <BotaoSilenciar usuario={i.autorUsuario} nome={i.autorNome} />
              </div>
            </li>
          ))}
        </ul>
      )}

      <h2 className={s.subtitulo}>Enviados por você (24 h)</h2>
      {enviados.length === 0 ? (
        <p className={s.dica}>Você não tem Instants ativos. Eles não ficam guardados: depois de 24 horas, somem.</p>
      ) : (
        <ul className={s.lista}>
          {enviados.map((i) => (
            <li key={i.id} className={s.item}>
              <div className={s.itemCorpo}>
                <p>{i.legenda ?? "Sem legenda"}</p>
                <p className={s.meta}>
                  {i.quando} · {i.expiraQuando} · visto por {i.vistos} de {i.destinatarios}
                  {i.reacoes > 0 ? ` · ${i.reacoes} ${i.reacoes === 1 ? "reação" : "reações"}` : ""}
                </p>
                <ul className={s.quem}>
                  {i.quem.map((d) => (
                    <li key={d.usuario}>
                      {d.nome} <span className={s.meta}>@{d.usuario}</span>
                      {": "}
                      {d.reacao ? <>reagiu <span role="img" aria-label={rotuloDaReacao(d.reacao) ?? "reação"}>{emojiDaReacao(d.reacao)}</span></> : d.visto ? `viu ${d.vistoQuando}` : "ainda não viu"}
                    </li>
                  ))}
                </ul>
              </div>
            </li>
          ))}
        </ul>
      )}

      {silenciados.length > 0 ? (
        <>
          <h2 className={s.subtitulo}>Silenciados</h2>
          <p className={s.dica}>Você não recebe Instants novos destas pessoas e elas não sabem. Os que já foram escondidos continuam escondidos.</p>
          <ul className={s.lista}>
            {silenciados.map((p) => (
              <li key={p.usuario} className={s.item}>
                <div className={s.itemLinha}>
                  <span className={s.itemLink}>
                    <span>
                      <strong>{p.nome}</strong> <span className={s.meta}>@{p.usuario}</span>
                    </span>
                  </span>
                  <BotaoSilenciar usuario={p.usuario} nome={p.nome} silenciado />
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}
