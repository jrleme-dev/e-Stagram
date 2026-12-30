"use client";

import { useEffect, useState } from "react";
import { PostCard } from "@/components/social/PostCard";
import { TEMAS_POST } from "@/features/temas/catalogo";
import type { PostView } from "@/features/feed/tipos";

const TEXTOS: Record<string, string> = {
  academia: "Treino de pernas feito! Quem vem amanhã às 6h?",
  corrida: "5 km antes do expediente. Quem topa a corrida de sábado?",
  natacao: "Primeira aula na piscina do clube. Já valeu o mergulho!",
  churrasco: "Churrasco de sexta no quintal. Levem o que quiser beber!",
  carnaval: "Bloquinho da firma está confirmado. Fantasia é obrigatória!",
  futebol: "Pelada de quinta, 19h. Faltam dois para fechar os times.",
  aniversario: "Hoje é o aniversário da Marina! Bolo às 15h na copa.",
  viagem: "Embarcando para o encontro regional. Boa viagem a todos!",
  cafe: "Café novo na copa do 2º andar. Aprovado por unanimidade.",
  musica: "Playlist da sexta aberta para sugestões. Mandem as suas!",
};

const ENQUETE: PostView["enquete"] = {
  encerraEm: "2099-01-01T12:00:00Z", encerrada: false, total: 10, meuVoto: "a",
  opcoes: [{ id: "a", posicao: 1, texto: "Sim, estou dentro", votos: 7 }, { id: "b", posicao: 2, texto: "Desta vez não", votos: 3 }],
};

function post(id: string, foto: boolean, comMenu: boolean, comEnquete: boolean): PostView {
  return {
    id: `previa-${id}-${foto ? "foto" : "texto"}`,
    autor: { nome: "Marina Lopes", usuario: "marina", cargo: undefined },
    texto: TEXTOS[id],
    quando: "5 min",
    quandoAbsoluto: "hoje",
    midias: foto && !comEnquete ? [{ alt: "Imagem de exemplo", largura: 1200, altura: 600 }] : [],
    curtidas: 12,
    comentarios: 3,
    curtido: false,
    meu: comMenu,
    podeEditar: false,
    tema: id,
    enquete: comEnquete ? ENQUETE : undefined,
  };
}

/** Controles locais da prévia (nada é gravado): aparência, formato e "Remover animações". */
export function GradeTemasPrevia() {
  const [escuro, setEscuro] = useState(false);
  const [foto, setFoto] = useState(true);
  const [enquete, setEnquete] = useState(false);
  const [menu, setMenu] = useState(false);
  const [quieto, setQuieto] = useState(false);
  const [largura, setLargura] = useState<"cheia" | "celular">("cheia");

  useEffect(() => {
    const raiz = document.documentElement;
    const antes = raiz.getAttribute("data-theme");
    raiz.setAttribute("data-theme", escuro ? "dark" : "light");
    return () => { if (antes) raiz.setAttribute("data-theme", antes); else raiz.removeAttribute("data-theme"); };
  }, [escuro]);
  useEffect(() => {
    const raiz = document.documentElement;
    if (quieto) raiz.setAttribute("data-quieto", ""); else raiz.removeAttribute("data-quieto");
    return () => raiz.removeAttribute("data-quieto");
  }, [quieto]);

  return (
    <main style={{ display: "grid", gap: "var(--space-4)", padding: "var(--space-4)", background: "var(--bg-canvas)", minHeight: "100vh" }}>
      <h1 style={{ fontSize: 22 }}>Prévia dos temas de post · ticket 68</h1>
      <fieldset style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-3)", border: "1px solid var(--border-control)", borderRadius: "var(--radius-md)", padding: "var(--space-3)" }}>
        <legend>Controles (simulação, nada é gravado)</legend>
        <label><input type="checkbox" checked={escuro} onChange={(e) => setEscuro(e.target.checked)} /> Escuro</label>
        <label><input type="checkbox" checked={foto} onChange={(e) => setFoto(e.target.checked)} /> Com foto</label>
        <label><input type="checkbox" checked={enquete} onChange={(e) => setEnquete(e.target.checked)} /> Com enquete (sem foto)</label>
        <label><input type="checkbox" checked={menu} onChange={(e) => setMenu(e.target.checked)} /> Com menu do autor (três pontos)</label>
        <label><input type="checkbox" checked={quieto} onChange={(e) => setQuieto(e.target.checked)} /> Remover animações</label>
        <label>Largura <select value={largura} onChange={(e) => setLargura(e.target.value as "cheia" | "celular")}><option value="cheia">Cheia</option><option value="celular">Celular (360 px)</option></select></label>
      </fieldset>
      <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: largura === "celular" ? "360px" : "repeat(auto-fit, minmax(340px, 1fr))", justifyContent: "start" }}>
        {TEMAS_POST.map((t) => <PostCard key={`${t.id}-${foto}-${menu}-${enquete}`} post={post(t.id, foto, menu, enquete)} />)}
      </div>
    </main>
  );
}
