"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Button, EmptyState, ErrorState, Spinner, Tabs } from "@/components/ui";
import { PostCard } from "@/components/social/PostCard";
import { montarSnapshot, salvarSnapshot } from "@/features/offline/snapshot";
import { carregarMais, contarNovos, lembrarAba } from "./acoes";
import type { AbaFeed, PostView } from "./tipos";
import s from "./feed.module.css";

const ABAS = [
  { id: "seguindo", rotulo: "Seguindo" },
  { id: "geral", rotulo: "Geral" },
];
const INTERVALO_NOVOS_MS = 60_000;

type Props = { aba: AbaFeed; iniciais: PostView[]; proximo: string | null; desde: string; uid: string };

// A página é remontada (key) a cada troca de aba ou atualização, então o estado nasce sempre dos dados do servidor.
export function FeedLista({ aba, iniciais, proximo, desde, uid }: Props) {
  const router = useRouter();
  const [posts, setPosts] = useState(iniciais);
  const [cursor, setCursor] = useState(proximo);
  const [carregando, setCarregando] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const [novos, setNovos] = useState(0);
  const [, startTransition] = useTransition();
  const ocupado = useRef(false);

  function trocar(id: string) {
    if (id === aba) return;
    void lembrarAba(id);
    startTransition(() => router.replace(`/feed?tab=${id}`, { scroll: false }));
  }

  const maisPosts = useCallback(async () => {
    if (!cursor || ocupado.current) return;
    ocupado.current = true;
    setCarregando(true);
    setFalhou(false);
    const r = await carregarMais(aba, cursor);
    if ("erro" in r) {
      setFalhou(true);
    } else {
      setPosts((atual) => {
        const ja = new Set(atual.map((p) => p.id));
        return [...atual, ...r.posts.filter((p) => !ja.has(p.id))];
      });
      setCursor(r.proximo);
    }
    setCarregando(false);
    ocupado.current = false;
  }, [aba, cursor]);

  // Guarda a primeira página (só texto, 24 h) para o modo offline. Só os dados do servidor, nunca os otimistas.
  useEffect(() => {
    salvarSnapshot(montarSnapshot(uid, aba, iniciais, Date.now()));
  }, [uid, aba, iniciais]);

  // "Ver novos posts": consulta só uma contagem (teto 99), apenas com a aba visível. Nunca insere sozinho na tela.
  useEffect(() => {
    let vivo = true;
    async function checar() {
      if (document.visibilityState !== "visible") return;
      const n = await contarNovos(aba, desde);
      if (vivo) setNovos(n);
    }
    const id = setInterval(checar, INTERVALO_NOVOS_MS);
    document.addEventListener("visibilitychange", checar);
    return () => {
      vivo = false;
      clearInterval(id);
      document.removeEventListener("visibilitychange", checar);
    };
  }, [aba, desde]);

  return (
    <div className={s.tabsWrap}>
      <Tabs abas={ABAS} ativa={aba} onChange={trocar} rotulo="Feed">
        {novos > 0 ? (
          <div className={s.novos}>
            <Button variant="secondary" onClick={() => router.refresh()}>
              {novos >= 99 ? "Ver 99+ novos posts" : novos === 1 ? "Ver 1 novo post" : `Ver ${novos} novos posts`}
            </Button>
          </div>
        ) : null}
        <div className={s.list}>
          {posts.length === 0 ? (
            aba === "seguindo" ? (
              <EmptyState
                titulo="Nada por aqui ainda"
                texto="Siga pessoas para ver os posts delas aqui, ou veja tudo no feed geral."
                acao={<Button variant="secondary" onClick={() => trocar("geral")}>Ver feed geral</Button>}
              />
            ) : (
              <EmptyState titulo="Ainda não há posts" texto="Seja a primeira pessoa a publicar." />
            )
          ) : (
            posts.map((p) => <PostCard key={p.id} post={p} />)
          )}
          {falhou ? (
            <ErrorState titulo="Não foi possível carregar mais" acao={<Button variant="secondary" onClick={() => void maisPosts()}>Tentar de novo</Button>} />
          ) : null}
          {cursor && !falhou ? (
            <div className={s.mais}>
              <Button variant="secondary" onClick={() => void maisPosts()} disabled={carregando}>
                {carregando ? <Spinner /> : null} {carregando ? "Carregando…" : "Ver mais"}
              </Button>
            </div>
          ) : null}
          <p className="sr-only" role="status">{carregando ? "Carregando mais posts" : ""}</p>
        </div>
      </Tabs>
    </div>
  );
}
