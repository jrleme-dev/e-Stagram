"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Button, EmptyState, ErrorState, Spinner } from "@/components/ui";
import { carregarMaisNotificacoes, marcarTodasLidas } from "./acoes";
import { useNaoLidas } from "./ContadorNaoLidas";
import type { NotificacaoView } from "./tipos";
import s from "./notificacoes.module.css";

const GRUPOS = ["Hoje", "Ontem", "Esta semana", "Anteriores"] as const;

type Props = { iniciais: NotificacaoView[]; proximo: string | null };

export function ListaNotificacoes({ iniciais, proximo }: Props) {
  const { zerar, atualizar } = useNaoLidas();
  const [itens, setItens] = useState(iniciais);
  const [cursor, setCursor] = useState(proximo);
  const [carregando, setCarregando] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const [marcando, setMarcando] = useState(false);
  const [erroMarcar, setErroMarcar] = useState(false);
  const ocupado = useRef(false);
  const temNaoLida = itens.some((i) => !i.lida);

  async function marcar() {
    setMarcando(true);
    setErroMarcar(false);
    const r = await marcarTodasLidas().catch(() => ({ ok: false }));
    if (r.ok) {
      setItens((l) => l.map((i) => ({ ...i, lida: true })));
      zerar();
      void atualizar();
    } else setErroMarcar(true);
    setMarcando(false);
  }

  async function mais() {
    if (!cursor || ocupado.current) return;
    ocupado.current = true;
    setCarregando(true);
    setFalhou(false);
    const r = await carregarMaisNotificacoes(cursor).catch(() => ({ erro: true as const }));
    if ("erro" in r) setFalhou(true);
    else {
      setItens((atual) => {
        const ja = new Set(atual.map((i) => i.id));
        return [...atual, ...r.itens.filter((i) => !ja.has(i.id))];
      });
      setCursor(r.proximo);
    }
    setCarregando(false);
    ocupado.current = false;
  }

  if (itens.length === 0) {
    return <EmptyState titulo="Nenhuma notificação" texto="Quando alguém seguir, curtir ou comentar, você vê aqui." />;
  }

  return (
    <div className={s.wrap}>
      <div className={s.barra}>
        <Button variant="secondary" onClick={() => void marcar()} loading={marcando} disabled={!temNaoLida}>Marcar tudo como lido</Button>
        <p role="alert" className={erroMarcar ? s.erro : "sr-only"}>{erroMarcar ? "Não foi possível marcar agora. Tente de novo." : ""}</p>
      </div>
      {GRUPOS.map((g) => {
        const doGrupo = itens.filter((i) => i.grupo === g);
        if (doGrupo.length === 0) return null;
        return (
          <section key={g} aria-label={g} className={s.grupo}>
            <h2 className={s.grupoTitulo}>{g}</h2>
            <ul className={s.lista}>
              {doGrupo.map((i) => {
                const conteudo = (
                  <>
                    <span className={s.ponto} aria-hidden="true" data-nova={!i.lida || undefined} />
                    <span className={s.texto}>
                      <span className={s.frase}>{i.frase}{!i.lida ? <span className="sr-only"> (não lida)</span> : null}</span>
                      {i.trecho ? <span className={s.trecho}>{i.trecho}</span> : null}
                      <time className={s.quando} title={i.quandoAbsoluto}>{i.quando}</time>
                    </span>
                  </>
                );
                return (
                  <li key={i.id} className={s.item} data-nova={!i.lida || undefined}>
                    {i.href ? <Link href={i.href} className={s.link}>{conteudo}</Link> : <div className={s.link}>{conteudo}</div>}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      {falhou ? <ErrorState titulo="Não foi possível carregar mais" acao={<Button variant="secondary" onClick={() => void mais()}>Tentar de novo</Button>} /> : null}
      {cursor && !falhou ? (
        <div className={s.mais}>
          <Button variant="secondary" onClick={() => void mais()} disabled={carregando}>
            {carregando ? <Spinner /> : null} {carregando ? "Carregando…" : "Ver mais"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
