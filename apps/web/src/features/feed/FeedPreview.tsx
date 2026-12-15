"use client";

import { useState } from "react";
import { Tabs, EmptyState, Button } from "@/components/ui";
import { Composer } from "@/components/social/Composer";
import { PostCard } from "@/components/social/PostCard";
import { POSTS } from "./fixtures";
import s from "./feed.module.css";

const ABAS = [
  { id: "seguindo", rotulo: "Seguindo" },
  { id: "geral", rotulo: "Geral" },
];

// Prévia com dados fictícios. A aba ativa vai para a URL (?tab=) e o cursor chega na fatia 3.
export function FeedPreview() {
  const [aba, setAba] = useState("geral");
  const lista = aba === "geral" ? POSTS : POSTS.slice(0, 1);
  return (
    <>
      <Composer nome="Júlia Matos" />
      <div className={s.tabsWrap}>
        <Tabs abas={ABAS} ativa={aba} onChange={setAba} rotulo="Feed">
          <div className={s.list}>
            {lista.length === 0 ? (
              <EmptyState titulo="Nada por aqui ainda" texto="Siga pessoas ou veja o feed geral." acao={<Button variant="secondary" onClick={() => setAba("geral")}>Ver feed geral</Button>} />
            ) : (
              lista.map((p) => <PostCard key={p.id} post={p} />)
            )}
          </div>
        </Tabs>
      </div>
    </>
  );
}
