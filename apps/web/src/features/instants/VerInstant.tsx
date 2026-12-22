"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Avatar, Button, Spinner } from "@/components/ui";
import { IconAlert, IconArrowLeft, IconClock, IconEye, IconEyeOff, IconLock } from "@/components/ui/icons";
import { BotaoDenunciar } from "@/features/governanca/BotaoDenunciar";
import { BotaoSilenciar } from "./BotaoSilenciar";
import { abrirInstant, reagirInstant } from "./acoes";
import { REACOES, type CodigoReacao } from "./tipos";
import s from "./instants.module.css";

type Aberto = { legenda: string | null; autorNome: string; autorUsuario: string };
type Fase = "fechado" | "abrindo" | "aberto" | "indisponivel" | "falha";
type Props = { id: string; autorNome: string; autorUsuario: string; expiraQuando: string };

// Visualização única. Esta tela só mostra quem enviou (a página não consome nada): o servidor só é chamado
// quando a pessoa aperta "Abrir Instant". O banco marca "visto" de forma atômica; a segunda tentativa, em qualquer aba, é recusada.
// Sem temporizador de fechamento, sem download, compartilhamento nem reabertura; não prometemos bloquear captura de tela.
export function VerInstant({ id, autorNome, autorUsuario, expiraQuando }: Props) {
  const [fase, setFase] = useState<Fase>("fechado");
  const [dados, setDados] = useState<Aberto | null>(null);
  const [imagem, setImagem] = useState<string | null>(null);
  const [reacao, setReacao] = useState<CodigoReacao | "ja" | null>(null);
  const [erroReacao, setErroReacao] = useState<string | null>(null);
  const [reagindo, setReagindo] = useState(false);
  const urlLocal = useRef<string | null>(null);
  const titulo = useRef<HTMLHeadingElement>(null);

  // A cópia local (Blob URL) é revogada ao sair da tela.
  useEffect(
    () => () => {
      if (urlLocal.current) URL.revokeObjectURL(urlLocal.current);
      urlLocal.current = null;
    },
    [],
  );
  useEffect(() => {
    titulo.current?.focus();
  }, [fase]);

  async function abrir() {
    if (fase === "abrindo") return;
    setFase("abrindo");
    const r = await abrirInstant(id).catch(() => ({ ok: false as const, motivo: "indisponivel" as const }));
    if (!r.ok) {
      setFase(r.motivo === "falha_arquivo" ? "falha" : "indisponivel");
      return;
    }
    try {
      // A URL assinada dura 30 s. Baixa para a memória (sem cache, sem referrer, sem credenciais) e mostra a cópia local.
      const resp = await fetch(r.url, { cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer" });
      if (!resp.ok) throw new Error("falha");
      const url = URL.createObjectURL(await resp.blob());
      urlLocal.current = url;
      setImagem(url);
      setDados({ legenda: r.legenda, autorNome: r.autorNome, autorUsuario: r.autorUsuario });
      setFase("aberto");
    } catch {
      setFase("falha");
    }
  }

  async function reagir(codigo: CodigoReacao) {
    if (reagindo || reacao !== null) return;
    setReagindo(true);
    setErroReacao(null);
    const r = await reagirInstant(id, codigo).catch(() => ({ ok: false as const, motivo: "indisponivel" as const }));
    if (r.ok) setReacao(codigo);
    else if (r.motivo === "ja_reagiu") setReacao("ja");
    else setErroReacao(r.motivo === "limite" ? "Muitas ações em pouco tempo. Tente de novo em instantes." : "Não foi possível reagir agora.");
    setReagindo(false);
  }

  if (fase === "indisponivel" || fase === "falha") {
    const indisponivel = fase === "indisponivel";
    return (
      <div className={s.fluxo}>
        <Link href="/instants" className={s.voltar}><IconArrowLeft size={20} />Voltar aos Instants</Link>
        <div className={s.centro}>
          <section className={`${s.painel} ${s.confirmacao}`} aria-labelledby="titulo-estado">
            <span className={s.icone}><IconAlert size={24} /></span>
            <h1 id="titulo-estado" ref={titulo} tabIndex={-1}>{indisponivel ? "Instant indisponível" : "Não foi possível mostrar a foto"}</h1>
            <p>
              {indisponivel
                ? "Este Instant já foi visto, foi desfeito ou expirou. Cada Instant só pode ser aberto uma vez."
                : "Houve um problema ao carregar a imagem. Como a visualização é única, ela pode não estar mais disponível."}
            </p>
            <Link href="/instants" className={`${s.linkBotao} ${s.primario}`}>Voltar aos Instants</Link>
          </section>
        </div>
      </div>
    );
  }

  if (fase !== "aberto" || !dados || !imagem) {
    const abrindo = fase === "abrindo";
    return (
      <div className={s.fluxo}>
        <Link href="/instants" className={s.voltar}><IconArrowLeft size={20} />Voltar aos Instants</Link>
        <div className={s.centro}>
          <section className={`${s.painel} ${s.confirmacao}`} aria-labelledby="titulo-confirmar">
            <div className={s.pessoa}>
              <Avatar nome={autorNome} usuario={autorUsuario} size={56} />
              <div className={s.identidade}>
                <strong>{autorNome}</strong>
                <span>@{autorUsuario}</span>
              </div>
            </div>
            <span className={s.icone}><IconEyeOff size={24} /></span>
            <h1 id="titulo-confirmar" ref={titulo} tabIndex={-1}>Instant de {autorNome}</h1>
            <p>Você poderá ver esta foto apenas uma vez. Depois de abrir, ela não poderá ser vista novamente.</p>
            <div className={s.nota}>
              <IconLock size={20} />
              <span>Não compartilhe a foto sem a permissão de quem enviou. Você pode voltar agora sem consumir o Instant. {expiraQuando[0].toUpperCase() + expiraQuando.slice(1)}.</span>
            </div>
            <div className={s.decisao}>
              <Link href="/instants" className={s.linkBotao} aria-disabled={abrindo || undefined} tabIndex={abrindo ? -1 : undefined}>Agora não</Link>
              <Button onClick={() => void abrir()} loading={abrindo}><IconEye size={20} />&nbsp;Abrir Instant</Button>
            </div>
            {abrindo ? <Spinner label="Abrindo" /> : null}
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className={s.visualizador}>
      <section aria-labelledby="titulo-aberto" className={`${s.painel} ${s.quadro}`}>
        <div className={s.cabecaVisor}>
          <Avatar nome={dados.autorNome} usuario={dados.autorUsuario} size={46} />
          <h1 id="titulo-aberto" ref={titulo} tabIndex={-1}>Instant de {dados.autorNome}</h1>
          <span className={s.umaVez}><IconEyeOff size={20} />Visualização única</span>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={imagem} alt={`Foto enviada por ${dados.autorNome}`} className={s.previa} draggable={false} referrerPolicy="no-referrer" />
        {dados.legenda ? <p className={s.legendaFoto}>{dados.legenda}</p> : null}
        <p className={s.dica} role="status"><IconClock size={20} /> Esta foto não poderá ser vista de novo.</p>
      </section>

      <aside className={`${s.painel} ${s.lateral}`} aria-label="Ações do Instant">
        <div>
          <h2 className={s.fato} style={{ fontSize: "var(--text-body-size)", margin: "0 0 10px" }}>Reagir</h2>
          <div role="group" aria-label="Reagir ao Instant" className={s.reacoes}>
            {REACOES.map((r) => (
              <button
                key={r.codigo}
                type="button"
                className={s.reacao}
                aria-label={r.rotulo}
                aria-pressed={reacao === r.codigo}
                disabled={reacao !== null || reagindo}
                onClick={() => void reagir(r.codigo)}
              >
                <span aria-hidden="true">{r.emoji}</span>
                <small aria-hidden="true">{r.rotulo}</small>
              </button>
            ))}
          </div>
          {reacao ? <p role="status" className={s.dica}>{reacao === "ja" ? "Você já reagiu a este Instant." : "Reação enviada."}</p> : null}
          {erroReacao ? <p className={s.erro} role="alert">{erroReacao}</p> : null}
        </div>

        <div className={s.acoesCheias}>
          <Link href="/instants" className={`${s.linkBotao} ${s.primario}`}>Fechar Instant</Link>
        </div>
        <div className={s.secundarias}>
          <BotaoDenunciar tipo="instant" alvo={id} />
          <BotaoSilenciar usuario={dados.autorUsuario} nome={dados.autorNome} />
        </div>
        <p className={s.dica}>Ao fechar, o Instant some para você. Não há como baixar, compartilhar ou reabrir.</p>
      </aside>
    </div>
  );
}
