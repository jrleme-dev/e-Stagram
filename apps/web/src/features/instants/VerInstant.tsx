"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button, Spinner } from "@/components/ui";
import { BotaoDenunciar } from "@/features/governanca/BotaoDenunciar";
import { BotaoSilenciar } from "./BotaoSilenciar";
import { abrirInstant, reagirInstant } from "./acoes";
import { REACOES, type CodigoReacao } from "./tipos";
import s from "./instants.module.css";

type Aberto = { url: string; legenda: string | null; autorNome: string; autorUsuario: string };
type Fase = "fechado" | "abrindo" | "aberto" | "indisponivel" | "falha";

// Visualização única: só abre quando a pessoa aperta "Abrir" (nunca ao carregar a página nem ao pré-carregar o link).
// O banco marca "visto" de forma atômica; a segunda tentativa, em qualquer aba, é recusada.
export function VerInstant({ id, autorNome }: { id: string; autorNome: string }) {
  const [fase, setFase] = useState<Fase>("fechado");
  const [dados, setDados] = useState<Aberto | null>(null);
  const [imagem, setImagem] = useState<string | null>(null);
  const [reacao, setReacao] = useState<CodigoReacao | "ja" | null>(null);
  const [erroReacao, setErroReacao] = useState<string | null>(null);
  const [reagindo, setReagindo] = useState(false);
  const urlLocal = useRef<string | null>(null);

  useEffect(
    () => () => {
      if (urlLocal.current) URL.revokeObjectURL(urlLocal.current);
    },
    [],
  );

  async function abrir() {
    setFase("abrindo");
    const r = await abrirInstant(id).catch(() => ({ ok: false as const, motivo: "indisponivel" as const }));
    if (!r.ok) {
      setFase(r.motivo === "falha_arquivo" ? "falha" : "indisponivel");
      return;
    }
    try {
      // A URL assinada dura 30 s. Baixa para a memória (sem cache) e mostra a cópia local, que some ao fechar a tela.
      const resp = await fetch(r.url, { cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer" });
      if (!resp.ok) throw new Error("falha");
      const url = URL.createObjectURL(await resp.blob());
      urlLocal.current = url;
      setImagem(url);
      setDados({ url: "", legenda: r.legenda, autorNome: r.autorNome, autorUsuario: r.autorUsuario });
      setFase("aberto");
    } catch {
      setFase("falha");
    }
  }

  async function reagir(codigo: CodigoReacao) {
    if (reagindo) return;
    setReagindo(true);
    setErroReacao(null);
    const r = await reagirInstant(id, codigo).catch(() => ({ ok: false as const, motivo: "indisponivel" as const }));
    if (r.ok) setReacao(codigo);
    else if (r.motivo === "ja_reagiu") setReacao("ja");
    else setErroReacao(r.motivo === "limite" ? "Muitas ações em pouco tempo. Tente de novo em instantes." : "Não foi possível reagir agora.");
    setReagindo(false);
  }

  if (fase === "indisponivel") {
    return (
      <section className={s.coluna}>
        <h1 className={s.titulo}>Instant indisponível</h1>
        <p>Este Instant já foi visto, foi desfeito ou expirou. Cada Instant só pode ser aberto uma vez.</p>
        <Link href="/instants" className={s.linkBotao}>Voltar aos Instants</Link>
      </section>
    );
  }
  if (fase === "falha") {
    return (
      <section className={s.coluna}>
        <h1 className={s.titulo}>Não foi possível mostrar a foto</h1>
        <p>Houve um problema ao carregar a imagem. Como a visualização é única, ela pode não estar mais disponível.</p>
        <Link href="/instants" className={s.linkBotao}>Voltar aos Instants</Link>
      </section>
    );
  }
  if (fase !== "aberto" || !dados || !imagem) {
    return (
      <section className={s.coluna}>
        <h1 className={s.titulo}>Instant de {autorNome}</h1>
        <p className={s.dica}>Você só pode ver uma vez. Depois que abrir, ele não poderá ser visto de novo. Por favor, não compartilhe sem a permissão de quem enviou.</p>
        <div className={s.acoes}>
          <Button onClick={() => void abrir()} loading={fase === "abrindo"}>Abrir Instant</Button>
          <Link href="/instants" className={s.linkBotao}>Agora não</Link>
        </div>
        {fase === "abrindo" ? <Spinner label="Abrindo" /> : null}
      </section>
    );
  }

  return (
    <section className={s.coluna} aria-labelledby="titulo-aberto">
      <h1 id="titulo-aberto" className={s.titulo}>Instant de {dados.autorNome}</h1>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={imagem} alt={`Foto enviada por ${dados.autorNome}`} className={s.previa} draggable={false} />
      {dados.legenda ? <p className={s.legendaFoto}>{dados.legenda}</p> : null}
      <p className={s.dica} role="status">Esta foto não poderá ser vista de novo.</p>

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
          </button>
        ))}
      </div>
      {reacao ? <p role="status">{reacao === "ja" ? "Você já reagiu a este Instant." : "Reação enviada."}</p> : null}
      {erroReacao ? <p className={s.erro} role="alert">{erroReacao}</p> : null}

      <div className={s.acoes}>
        <Link href="/instants" className={s.linkBotao}>Fechar</Link>
        <BotaoDenunciar tipo="instant" alvo={id} />
        <BotaoSilenciar usuario={dados.autorUsuario} nome={dados.autorNome} />
      </div>
    </section>
  );
}
