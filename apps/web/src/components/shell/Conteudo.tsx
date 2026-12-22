"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import s from "./shell.module.css";

// Variações de layout por rota (v2.0 §5.1): feed com contexto (a própria página monta as duas colunas),
// formulários centralizados, conversas em painel duplo e demais telas com o contexto "Sobre" ao lado.
function variante(caminho: string): "feed" | "amplo" | "foco" | "largo" | "padrao" {
  if (caminho === "/feed") return "feed";
  // Perfil e Instants (UI-UX v1.0): largura de até 1232 px; a própria página monta colunas e painéis.
  if (/^\/u\/[^/]+$/.test(caminho) || caminho === "/instants" || caminho.startsWith("/instants/") || caminho === "/agenda" || caminho.startsWith("/agenda/")) return "largo";
  if (caminho.startsWith("/mensagens")) return "amplo";
  if (caminho === "/publicar" || caminho === "/configuracoes") return "foco";
  return "padrao";
}

export function Conteudo({ children, painel, painelFeed, topo }: { children: ReactNode; painel?: ReactNode; painelFeed?: ReactNode; topo?: ReactNode }) {
  const v = variante(usePathname());
  const comPainel = (v === "padrao" || v === "feed") && painel;
  return (
    <div className={`${s.layout} ${v === "feed" ? s.layoutFeed : ""} ${v === "amplo" ? s.layoutAmplo : ""} ${v === "foco" ? s.layoutFoco : ""} ${v === "largo" ? s.layoutLargo : ""} ${comPainel && v === "padrao" ? s.layoutPainel : ""}`}>
      <main id="conteudo" className={s.main} tabIndex={-1}>
        {topo}
        {children}
      </main>
      {comPainel ? <aside className={s.aside} aria-label="Contexto da página">{v === "feed" ? painelFeed : null}{painel}</aside> : null}
    </div>
  );
}
