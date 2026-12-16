"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Dialog, EmptyState, ErrorState, Spinner } from "@/components/ui";
import { criarFigurinha, listarFigurinhas } from "./acoes";
import { FigurinhaImg } from "./FigurinhaImg";
import type { FigurinhaView, PaginaFigurinhas } from "./tipos";
import { gravacaoDisponivel, gravarSom, tocarSom } from "./som";
import s from "./figurinhas.module.css";

type Aba = "todas" | "minhas";
const MSG = {
  arquivo: "Não foi possível usar esse arquivo. Use PNG, JPEG, WebP ou GIF de até 2 MB.",
  limite: "Limite de figurinhas criadas atingido (30 por pessoa e 20 por dia).",
  indisponivel: "Não foi possível criar agora. Tente de novo.",
} as const;

type Props = { onFechar: () => void; onEscolher: (f: FigurinhaView) => void };

// Biblioteca comum de figurinhas: todas as pessoas veem as mesmas; criar uma igual a outra reaproveita a existente.
export function SeletorFigurinhas({ onFechar, onEscolher }: Props) {
  const [aba, setAba] = useState<Aba>("todas");
  const [itens, setItens] = useState<FigurinhaView[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [tentativa, setTentativa] = useState(0);
  const [falhou, setFalhou] = useState(false);
  const [criando, setCriando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const arquivo = useRef<HTMLInputElement>(null);
  const [pendente, setPendente] = useState<File | null>(null);
  const [som, setSom] = useState<File | null>(null);
  const [gravando, setGravando] = useState(false);

  function aplicar(r: PaginaFigurinhas | { erro: true }, anexar: boolean) {
    if ("erro" in r) setFalhou(true);
    else {
      setItens((atual) => (anexar ? [...atual, ...r.itens.filter((x) => !atual.some((y) => y.id === x.id))] : r.itens));
      setCursor(r.proximo);
    }
    setCarregando(false);
  }

  // Primeira página: ao abrir (o componente só existe aberto) e a cada troca de aba. Sem setState síncrono no efeito.
  useEffect(() => {
    let vivo = true;
    void listarFigurinhas(aba === "minhas").catch(() => ({ erro: true as const })).then((r) => { if (vivo) aplicar(r, false); });
    return () => { vivo = false; };
  }, [aba, tentativa]);

  function trocarAba(a: Aba) {
    if (a === aba) return;
    setItens([]); setCursor(null); setFalhou(false); setCarregando(true);
    setAba(a);
  }

  function tentarDeNovo() {
    setFalhou(false); setCarregando(true);
    if (cursor === null) setTentativa((t) => t + 1);
    else void listarFigurinhas(aba === "minhas", cursor).catch(() => ({ erro: true as const })).then((r) => aplicar(r, true));
  }

  function verMais() {
    if (!cursor) return;
    setCarregando(true);
    void listarFigurinhas(aba === "minhas", cursor).catch(() => ({ erro: true as const })).then((r) => aplicar(r, true));
  }

  function aoEscolherArquivo(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setPendente(f);
    setSom(null);
    setAviso(null);
  }

  async function gravar() {
    setGravando(true);
    setAviso(null);
    const r = await gravarSom();
    setGravando(false);
    if (r.ok) setSom(r.arquivo);
    else setAviso(r.motivo === "permissao" ? "Sem acesso ao microfone. Libere nas permissões do navegador." : "Não foi possível gravar neste navegador.");
  }

  async function criar() {
    if (!pendente) return;
    setCriando(true);
    setAviso(null);
    const dados = new FormData();
    dados.set("arquivo", pendente);
    if (som) dados.set("som", som);
    const r = await criarFigurinha(dados).catch(() => ({ ok: false as const, motivo: "indisponivel" as const }));
    setCriando(false);
    if (!r.ok) { setAviso(MSG[r.motivo]); return; }
    setAviso(r.reaproveitada ? "Essa figurinha já existia na biblioteca; usamos a mesma." : null);
    setPendente(null);
    setSom(null);
    onEscolher(r.figurinha);
  }

  return (
    <Dialog aberto onFechar={onFechar} titulo="Figurinhas" variante="sheet">
      <div className={s.abas} role="group" aria-label="Biblioteca">
        {(["todas", "minhas"] as const).map((a) => (
          <Button key={a} variant={aba === a ? "primary" : "secondary"} aria-pressed={aba === a} onClick={() => trocarAba(a)}>
            {a === "todas" ? "Todas" : "Minhas"}
          </Button>
        ))}
        <Button variant="secondary" disabled={criando || gravando} onClick={() => arquivo.current?.click()}>Criar figurinha</Button>
        <input ref={arquivo} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={aoEscolherArquivo} />
      </div>
      {pendente ? (
        <div className={s.novo} role="group" aria-label="Nova figurinha">
          <p>Imagem: <strong>{pendente.name.slice(0, 40)}</strong></p>
          <div className={s.novoAcoes}>
            {gravacaoDisponivel() ? (
              <Button variant="secondary" loading={gravando} onClick={() => void gravar()} disabled={criando}>
                {gravando ? "Gravando (3 s)…" : som ? "Regravar som" : "Gravar som (até 3 s)"}
              </Button>
            ) : null}
            {som ? <Button variant="ghost" onClick={() => { const u = URL.createObjectURL(som); tocarSom(u); }} disabled={criando}>Ouvir</Button> : null}
            {som ? <Button variant="ghost" onClick={() => setSom(null)} disabled={criando}>Remover som</Button> : null}
          </div>
          <div className={s.novoAcoes}>
            <Button loading={criando} onClick={() => void criar()}>Criar e usar</Button>
            <Button variant="ghost" onClick={() => { setPendente(null); setSom(null); }} disabled={criando}>Cancelar</Button>
          </div>
        </div>
      ) : null}
      <p role="status" className={aviso ? s.aviso : "sr-only"}>{aviso}</p>
      {itens.length === 0 && !carregando && !falhou ? (
        <EmptyState titulo="Nenhuma figurinha aqui" texto="Crie a primeira a partir de uma imagem sua." />
      ) : (
        <ul className={s.grade}>
          {itens.map((f) => (
            <li key={f.id}>
              <button type="button" className={s.item} onClick={() => onEscolher(f)} aria-label={f.animada ? "Usar figurinha animada" : "Usar figurinha"}>
                {f.url ? <FigurinhaImg url={f.url} alt="" className={s.imagem} tamanho={96} /> : <span aria-hidden="true">?</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {carregando ? <p className={s.centro}><Spinner /> Carregando…</p> : null}
      {falhou ? <ErrorState titulo="Não foi possível carregar" acao={<Button variant="secondary" onClick={tentarDeNovo}>Tentar de novo</Button>} /> : null}
      {cursor && !carregando && !falhou ? <p className={s.centro}><Button variant="secondary" onClick={verMais}>Ver mais</Button></p> : null}
    </Dialog>
  );
}
