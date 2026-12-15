"use client";

import { useRef, useState } from "react";
import { Button, EmptyState, ErrorState, Spinner } from "@/components/ui";
import { PostCard } from "@/components/social/PostCard";
import { carregarMais } from "@/features/feed/acoes";
import type { PostView } from "@/features/feed/tipos";
import s from "@/features/feed/feed.module.css";

type Props = { autorId: string; iniciais: PostView[]; proximo: string | null; vazio: string };

export function ListaPosts({ autorId, iniciais, proximo, vazio }: Props) {
  const [posts, setPosts] = useState(iniciais);
  const [cursor, setCursor] = useState(proximo);
  const [carregando, setCarregando] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const ocupado = useRef(false);

  async function mais() {
    if (!cursor || ocupado.current) return;
    ocupado.current = true;
    setCarregando(true);
    setFalhou(false);
    const r = await carregarMais("perfil", cursor, autorId);
    if ("erro" in r) setFalhou(true);
    else {
      setPosts((atual) => {
        const ja = new Set(atual.map((p) => p.id));
        return [...atual, ...r.posts.filter((p) => !ja.has(p.id))];
      });
      setCursor(r.proximo);
    }
    setCarregando(false);
    ocupado.current = false;
  }

  if (posts.length === 0) return <EmptyState titulo="Nada por aqui ainda" texto={vazio} />;
  return (
    <div className={s.list}>
      {posts.map((p) => <PostCard key={p.id} post={p} />)}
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
