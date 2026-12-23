"use client";

import { useState } from "react";
import { dataValida, festivoDoDia, SEM_EXCECOES } from "@/lib/festivos";
import { estadoVisual } from "@/lib/festivos";
import { IDS_FESTIVOS, DATAS_FESTIVAS } from "@e-stagram/design-tokens/festivos.generated";

const BOTOES = [["ativo", "Ativo"], ["desabilitado", "Desabilitado"], ["carregando", "Carregando"], ["confirmacao", "Confirmação"], ["destrutivo", "Destrutivo"]] as const;

/** Controles da prévia (estado efêmero, nada é gravado) e dois painéis isolados (claro e escuro) em iframes. */
export function GradePrevia({ dataInicial }: { dataInicial: string }) {
  const [data, setData] = useState(dataInicial);
  const [tema, setTema] = useState("auto");
  const [temaLigado, setTemaLigado] = useState(true);
  const [efeitos, setEfeitos] = useState(true);
  const [quieto, setQuieto] = useState(false);
  const [etapa, setEtapa] = useState<"1" | "2">("2");
  const [tela, setTela] = useState<"feed" | "login">("feed");
  const [botao, setBotao] = useState<(typeof BOTOES)[number][0]>("ativo");
  const [compacto, setCompacto] = useState(false);
  const [replay, setReplay] = useState(0);

  const calendario = dataValida(data) ? festivoDoDia(data, SEM_EXCECOES)?.paleta ?? null : null;
  const escolhido = tema === "auto" ? calendario : tema === "padrao" ? null : tema;
  const v = estadoVisual(escolhido !== null, temaLigado, efeitos);
  const paleta = v.tema && escolhido ? escolhido : "padrao";
  const q = (modo: string) =>
    `/temas-previa/painel?${new URLSearchParams({ tema: paleta, modo, tela, etapa, deco: v.decoracao ? "1" : "0", quieto: quieto ? "1" : "0", botao, replay: String(replay) })}`;
  const larg = compacto ? 390 : undefined;

  return (
    <div style={{ display: "grid", gap: "var(--space-4)", padding: "var(--space-4)" }}>
      <h1 style={{ fontSize: 22 }}>Prévia dos temas festivos · 51e</h1>
      <fieldset style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-3)", border: "1px solid var(--border-control)", borderRadius: "var(--radius-md)", padding: "var(--space-3)" }}>
        <legend>Controles (simulação, nada é gravado)</legend>
        <label>Data <input type="date" value={data} onChange={(e) => setData(e.target.value)} /></label>
        <label>Tema <select value={tema} onChange={(e) => setTema(e.target.value)}>
          <option value="auto">Pelo calendário ({calendario ?? "padrão"})</option>
          <option value="padrao">Padrão</option>
          {IDS_FESTIVOS.map((id) => <option key={id} value={id}>{DATAS_FESTIVAS.find((d) => d.id === id)?.nome}</option>)}
        </select></label>
        <label>Etapa <select value={etapa} onChange={(e) => setEtapa(e.target.value as "1" | "2")}><option value="1">1 (cores, filetes, enfeite)</option><option value="2">2 (inclui motivos, faixa, brilho)</option></select></label>
        <label>Tela <select value={tela} onChange={(e) => setTela(e.target.value as "feed" | "login")}><option value="feed">Feed</option><option value="login">Login</option></select></label>
        <label>Botão <select value={botao} onChange={(e) => setBotao(e.target.value as typeof botao)}>{BOTOES.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></label>
        <label><input type="checkbox" checked={temaLigado} onChange={(e) => setTemaLigado(e.target.checked)} /> Temas de datas festivas</label>
        <label><input type="checkbox" checked={efeitos} disabled={!temaLigado} onChange={(e) => setEfeitos(e.target.checked)} /> Efeitos decorativos</label>
        <label><input type="checkbox" checked={quieto} onChange={(e) => setQuieto(e.target.checked)} /> Remover animações</label>
        <label><input type="checkbox" checked={compacto} onChange={(e) => setCompacto(e.target.checked)} /> Largura compacta (390 px)</label>
        <button type="button" onClick={() => setReplay((n) => n + 1)} aria-label="Repetir a abertura">↻ Repetir abertura</button>
      </fieldset>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-4)" }}>
        {(["claro", "escuro"] as const).map((modo) => (
          <figure key={modo} style={{ margin: 0, flex: larg ? "0 0 auto" : "1 1 360px", minWidth: 0 }}>
            <figcaption style={{ marginBottom: 6, color: "var(--text-secondary)" }}>{modo === "claro" ? "Claro" : "Escuro"}</figcaption>
            <iframe title={`Painel ${modo}`} src={q(modo)} style={{ width: larg ?? "100%", maxWidth: "100%", height: 700, border: "1px solid var(--border-control)", borderRadius: "var(--radius-md)", background: "var(--bg-canvas)" }} />
          </figure>
        ))}
      </div>
    </div>
  );
}
