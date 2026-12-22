"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button, EmptyState, ErrorState, IconComment, IconHeart, IconImage, Spinner } from "@/components/ui";
import { PostCard } from "@/components/social/PostCard";
import { carregarMais } from "@/features/feed/acoes";
import type { PostView } from "@/features/feed/tipos";
import f from "@/features/feed/feed.module.css";
import s from "./perfil.module.css";

type Props = { autorId: string; iniciais: PostView[]; proximo: string | null; vazio: string };
type Filtro = "todas" | "midias";
type Visao = "lista" | "grade";

// Mídias é só um filtro sobre os posts já paginados (não há outro modelo de conteúdo): se a primeira página não tem
// nenhuma mídia, busca as próximas sozinho (até 5 páginas) em vez de mostrar "vazio" com posts ainda por carregar.
const PAGINAS_AUTOMATICAS = 5;

export function ConteudoPerfil({ autorId, iniciais, proximo, vazio }: Props) {
  const [posts, setPosts] = useState(iniciais);
  const [cursor, setCursor] = useState(proximo);
  const [carregando, setCarregando] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [visao, setVisao] = useState<Visao>("lista");
  const ocupado = useRef(false);
  const automaticas = useRef(0);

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

  const visiveis = filtro === "midias" ? posts.filter((p) => p.midias.length > 0) : posts;

  useEffect(() => {
    if (filtro !== "midias" || visiveis.length > 0 || !cursor || falhou || carregando) return;
    if (automaticas.current >= PAGINAS_AUTOMATICAS) return;
    automaticas.current += 1;
    void mais();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `mais` só lê estado atual e a guarda `ocupado` evita duplicar
  }, [filtro, visiveis.length, cursor, falhou, carregando]);

  function escolherFiltro(novo: Filtro) {
    automaticas.current = 0;
    setFiltro(novo);
  }

  return (
    <section className={s.feed} aria-label="Publicações do perfil" id="publicacoes">
      <div className={s.ferramentas}>
        <div className={s.abas} role="group" aria-label="Filtrar publicações">
          <button type="button" className={s.aba} aria-pressed={filtro === "todas"} onClick={() => escolherFiltro("todas")}>Publicações</button>
          <button type="button" className={s.aba} aria-pressed={filtro === "midias"} onClick={() => escolherFiltro("midias")}><IconImage size={20} /> Mídias</button>
        </div>
        <div className={s.visoes} role="group" aria-label="Visualização">
          <button type="button" className={s.visao} aria-pressed={visao === "lista"} aria-label="Visualização em lista" title="Lista" onClick={() => setVisao("lista")}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M7 6h14M7 12h14M7 18h14M3 6h.01M3 12h.01M3 18h.01" /></svg>
          </button>
          <button type="button" className={s.visao} aria-pressed={visao === "grade"} aria-label="Visualização em grade" title="Grade" onClick={() => setVisao("grade")}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></svg>
          </button>
        </div>
      </div>

      <div aria-live="polite">
        {visiveis.length === 0 ? (
          carregando || (filtro === "midias" && cursor && !falhou) ? (
            <div className={s.carregando}><Spinner /> Carregando…</div>
          ) : (
            <EmptyState
              titulo={filtro === "midias" ? "Nenhuma mídia" : "Nada por aqui ainda"}
              texto={filtro === "midias" ? "As publicações com imagens aparecem aqui." : vazio}
            />
          )
        ) : visao === "lista" ? (
          <div className={f.list} style={{ paddingTop: 0 }}>
            {visiveis.map((p) => <PostCard key={p.id} post={p} />)}
          </div>
        ) : (
          <ul className={s.grade}>
            {visiveis.map((p) => <li key={p.id}><Miniatura post={p} /></li>)}
          </ul>
        )}
      </div>

      {falhou ? <ErrorState titulo="Não foi possível carregar mais" acao={<Button variant="secondary" onClick={() => void mais()}>Tentar de novo</Button>} /> : null}
      {cursor && !falhou && visiveis.length > 0 ? (
        <div className={f.mais}>
          <Button variant="secondary" onClick={() => void mais()} disabled={carregando}>
            {carregando ? <Spinner /> : null} {carregando ? "Carregando…" : "Ver mais"}
          </Button>
        </div>
      ) : null}
    </section>
  );
}

// Miniatura quadrada (recorta a prévia; a imagem inteira aparece no post). Abre o post, com todas as interações.
function Miniatura({ post }: { post: PostView }) {
  const midia = post.midias.find((m) => m.url);
  const resumo = (post.texto || midia?.alt || "Publicação").slice(0, 70);
  return (
    <Link href={`/post/${post.id}`} className={s.miniatura} data-sem-imagem={midia ? undefined : ""} aria-label={`Abrir publicação: ${resumo}`}>
      {midia?.url ? (
        // eslint-disable-next-line @next/next/no-img-element -- URL assinada do Storage, já redimensionada no envio
        <img src={midia.url} alt="" width={midia.largura} height={midia.altura} loading="lazy" decoding="async" referrerPolicy="no-referrer" />
      ) : (
        <span className={s.miniaturaTexto}>{post.texto}</span>
      )}
      <span className={s.miniaturaMeta}>
        <span><IconHeart size={20} /> {post.curtidas ?? 0}</span>
        <span><IconComment size={20} /> {post.comentarios ?? 0}</span>
      </span>
    </Link>
  );
}
