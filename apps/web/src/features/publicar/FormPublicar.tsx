"use client";

import { useActionState, useEffect, useRef, useState, startTransition } from "react";
import { Avatar, Button, IconCamera, IconImage, IconPoll, Input } from "@/components/ui";
import { CriarEnquete, rascunhoInicial, type RascunhoEnquete } from "@/features/enquetes/CriarEnquete";
import { DURACAO_PADRAO, validarOpcoes } from "@/features/enquetes/tipos";
import { useOnline } from "@/lib/conectividade";
import { SeletorEmoji } from "@/features/emoji/SeletorEmoji";
import { sugerirMencoes, type Sugestao } from "@/features/mencoes/acoes";
import { mencaoEmDigitacao } from "@/features/mencoes/texto";
import m from "@/features/mencoes/mencoes.module.css";
import { SeletorTema } from "@/features/temas/SeletorTema";
import { publicar } from "./acoes";
import type { EstadoPublicar } from "./estado";
import { ehGifArquivo, prepararGif, reduzirImagem, tipoAceito, type Reduzida } from "./reduzir";
import s from "./publicar.module.css";

const LIMITE = 280;
const MAX_IMAGENS = 4;
// Conta por pontos de código Unicode (um emoji conta 1), igual ao banco.
const contar = (t: string) => Array.from(t).length;

type Anexo = Reduzida & { chave: string; alt: string; gif?: boolean };

export function FormPublicar({ nome }: { nome: string }) {
  const [estado, acao, pendente] = useActionState<EstadoPublicar, FormData>(publicar, {});
  const online = useOnline();
  const [texto, setTexto] = useState("");
  const [anexos, setAnexos] = useState<Anexo[]>([]);
  const [aviso, setAviso] = useState<string | null>(null);
  const [lendo, setLendo] = useState(false);
  const [enquete, setEnquete] = useState<RascunhoEnquete | null>(null);
  const [tema, setTema] = useState<string | null>(null);
  const idEnvio = useRef<string | null>(null);
  const urlsAtivas = useRef<Set<string>>(new Set());
  const seletor = useRef<HTMLInputElement>(null);
  const seletorCamera = useRef<HTMLInputElement>(null);
  const areaTexto = useRef<HTMLTextAreaElement>(null);
  const [sugestoes, setSugestoes] = useState<Sugestao[]>([]);
  const [ativa, setAtiva] = useState(0);
  const [alvo, setAlvo] = useState<{ inicio: number; fim: number } | null>(null);
  const pedido = useRef(0);
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);

  // O texto e as imagens ficam no estado do cliente, então um erro do servidor não perde nada.
  // Depois de um erro, a próxima tentativa usa um novo id (o anterior pode ter deixado rastro).
  useEffect(() => {
    if (estado.erro) idEnvio.current = null;
  }, [estado]);

  useEffect(() => {
    const urls = urlsAtivas.current;
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  // Ao digitar "@trecho", pede sugestões ao servidor (quem eu sigo vem primeiro). Só o banco decide quem pode ser marcado.
  function aoDigitar(valor: string, cursor: number) {
    setTexto(valor);
    const em = mencaoEmDigitacao(valor, cursor);
    const meu = ++pedido.current;
    if (espera.current) clearTimeout(espera.current);
    if (!em) {
      setSugestoes([]);
      setAlvo(null);
      return;
    }
    setAlvo({ inicio: em.inicio, fim: cursor });
    espera.current = setTimeout(() => {
      void sugerirMencoes(em.consulta).then((r) => {
        if (meu !== pedido.current) return;
        setSugestoes(r.ok ? r.itens : []);
        setAtiva(0);
      });
    }, 150); // espera 150 ms sem digitar: poupa idas ao servidor
  }

  function escolherSugestao(s: Sugestao) {
    if (!alvo) return;
    const depois = texto.slice(alvo.fim);
    const novo = `${texto.slice(0, alvo.inicio)}@${s.usuario}${depois.startsWith(" ") ? "" : " "}${depois}`;
    const pos = alvo.inicio + s.usuario.length + 2;
    setTexto(novo);
    setSugestoes([]);
    setAlvo(null);
    pedido.current++;
    requestAnimationFrame(() => {
      areaTexto.current?.focus();
      areaTexto.current?.setSelectionRange(pos, pos);
    });
  }

  function aoTeclar(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (sugestoes.length === 0) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setAtiva((a) => (a + 1) % sugestoes.length); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAtiva((a) => (a - 1 + sugestoes.length) % sugestoes.length); }
    else if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); escolherSugestao(sugestoes[ativa]); }
    else if (e.key === "Escape") { e.preventDefault(); setSugestoes([]); pedido.current++; }
  }

  const n = contar(texto);
  const passou = n > LIMITE;
  const perto = n >= LIMITE - 20;
  const vazio = texto.trim().length === 0 && anexos.length === 0;
  const opcoesOk = enquete === null || validarOpcoes(enquete.opcoes).ok;

  async function escolher(arquivos: FileList | null) {
    if (!arquivos || arquivos.length === 0) return;
    setAviso(null);
    setLendo(true);
    const temGif = anexos.some((a) => a.gif);
    const vagas = temGif ? 0 : MAX_IMAGENS - anexos.length;
    const lista = Array.from(arquivos);
    const novos: Anexo[] = [];
    let problema: string | null = temGif ? "Um GIF vai sozinho: remova o GIF para anexar outras imagens." : lista.length > vagas ? `No máximo ${MAX_IMAGENS} imagens por publicação.` : null;
    for (const arquivo of lista.slice(0, vagas)) {
      if (!tipoAceito(arquivo)) {
        problema = "Use imagens JPEG, PNG, WebP ou GIF.";
        continue;
      }
      if (ehGifArquivo(arquivo)) {
        if (anexos.length > 0 || novos.length > 0 || lista.length > 1) {
          problema = "Um GIF vai sozinho: anexe só o GIF ou só imagens.";
          continue;
        }
        const g = prepararGif(arquivo);
        if (!g) {
          problema = "O GIF passa de 3 MB ou está vazio. Escolha um menor.";
          continue;
        }
        urlsAtivas.current.add(g.url);
        novos.push({ ...g, chave: crypto.randomUUID(), alt: "", gif: true });
        continue;
      }
      const r = await reduzirImagem(arquivo);
      if (!r) {
        problema = "Não foi possível ler uma das imagens. Tente outra.";
        continue;
      }
      urlsAtivas.current.add(r.url);
      novos.push({ ...r, chave: crypto.randomUUID(), alt: "" });
    }
    setAnexos((atual) => [...atual, ...novos]);
    setAviso(problema);
    setLendo(false);
    if (seletor.current) seletor.current.value = "";
    if (seletorCamera.current) seletorCamera.current.value = "";
  }

  function remover(chave: string) {
    setAnexos((atual) => {
      const alvo = atual.find((a) => a.chave === chave);
      if (alvo) {
        URL.revokeObjectURL(alvo.url);
        urlsAtivas.current.delete(alvo.url);
      }
      return atual.filter((a) => a.chave !== chave);
    });
    setAviso(null);
  }

  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pendente || lendo || passou || vazio || !opcoesOk) return;
    idEnvio.current ??= crypto.randomUUID();
    const fd = new FormData();
    fd.set("id", idEnvio.current);
    fd.set("texto", texto);
    if (tema && !enquete) fd.set("tema", tema);
    if (enquete) {
      fd.set("enquete_duracao", String(enquete.duracao));
      enquete.opcoes.forEach((o, i) => fd.set(`enquete_${i}`, o));
    } else {
      anexos.forEach((a, i) => {
        fd.set(`imagem_${i}`, a.blob, `imagem_${i}.${a.gif ? "gif" : "jpg"}`);
        fd.set(`alt_${i}`, a.alt);
      });
    }
    startTransition(() => acao(fd));
  }

  return (
    <form className={s.form} onSubmit={enviar} noValidate>
      <Avatar nome={nome} size={40} />
      <div className={s.main}>
        <label htmlFor="publicar-texto" className="sr-only">O que você quer compartilhar?</label>
        <div className={m.caixa}>
          <textarea
            ref={areaTexto}
            id="publicar-texto"
            className={s.texto}
            placeholder="O que você quer compartilhar? Use @ para marcar alguém."
            rows={4}
            value={texto}
            onChange={(e) => { aoDigitar(e.target.value, e.target.selectionStart); }}
            onKeyDown={aoTeclar}
            onBlur={() => setTimeout(() => setSugestoes([]), 150)}
            role="combobox"
            aria-expanded={sugestoes.length > 0}
            aria-controls="publicar-sugestoes"
            aria-autocomplete="list"
            aria-activedescendant={sugestoes.length > 0 ? `sugestao-${ativa}` : undefined}
            aria-describedby="publicar-contador"
            aria-invalid={passou || undefined}
            disabled={pendente}
          />
          {sugestoes.length > 0 ? (
            <ul id="publicar-sugestoes" role="listbox" aria-label="Pessoas para marcar" className={m.lista}>
              {sugestoes.map((sg, i) => (
                <li
                  key={sg.usuario}
                  id={`sugestao-${i}`}
                  role="option"
                  aria-selected={i === ativa}
                  className={m.opcao}
                  onMouseDown={(e) => { e.preventDefault(); escolherSugestao(sg); }}
                >
                  <strong>@{sg.usuario}</strong>
                  <span className={m.nomeOpcao}>{sg.nome}{sg.sigo ? " · você segue" : ""}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        {anexos.length > 0 ? (
          <ul className={s.anexos} aria-label="Imagens do post">
            {anexos.map((a, i) => (
              <li key={a.chave} className={s.anexo}>
                {/* eslint-disable-next-line @next/next/no-img-element -- prévia local (blob:), não passa pelo otimizador */}
                <img src={a.url} alt={`Prévia da imagem ${i + 1}`} className={s.miniatura} />
                <div className={s.anexoCampos}>
                  <Input
                    label={`Texto alternativo da imagem ${i + 1} (opcional)`}
                    hint="Descreva a imagem para quem não consegue vê-la."
                    maxLength={200}
                    value={a.alt}
                    disabled={pendente}
                    onChange={(e) => setAnexos((atual) => atual.map((x) => (x.chave === a.chave ? { ...x, alt: e.target.value } : x)))}
                  />
                  <Button variant="ghost" onClick={() => remover(a.chave)} disabled={pendente} aria-label={`Remover imagem ${i + 1}`}>
                    Remover
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        ) : null}

        {enquete ? <CriarEnquete valor={enquete} aoMudar={setEnquete} aoRemover={() => setEnquete(null)} desabilitado={pendente} /> : null}

        <SeletorTema valor={enquete ? null : tema} aoMudar={setTema} desabilitado={pendente || enquete !== null} motivoDesabilitado="Post com enquete não leva tema." nome={nome} texto={texto} />

        {aviso ? <p className={s.erro} role="alert">{aviso}</p> : null}
        {estado.erro ? <p className={s.erro} role="alert">{estado.erro}</p> : null}

        <div className={s.barra}>
          <input
            ref={seletor}
            id="publicar-imagens"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            multiple
            hidden
            onChange={(e) => void escolher(e.target.files)}
            disabled={pendente || anexos.length >= MAX_IMAGENS || enquete !== null}
          />
          {/* Câmera: em celular abre o app de câmera; no computador cai no seletor de arquivos. A foto passa pela mesma validação e redução. */}
          <input
            ref={seletorCamera}
            id="publicar-camera"
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            onChange={(e) => void escolher(e.target.files)}
            disabled={pendente || anexos.length >= MAX_IMAGENS}
          />
          <div className={s.anexarGrupo}>
            <button
              type="button"
              className={s.anexar}
              aria-label={lendo ? "Preparando imagens…" : `Tirar foto com a câmera (${anexos.length}/${MAX_IMAGENS})`}
              title="Tirar foto com a câmera"
              aria-busy={lendo || undefined}
              onClick={() => seletorCamera.current?.click()}
              disabled={pendente || lendo || anexos.length >= MAX_IMAGENS || enquete !== null}
            >
              <IconCamera size={24} /> <span className={s.anexarRotulo}>Câmera</span>
            </button>
            <button
              type="button"
              className={s.anexar}
              aria-label={lendo ? "Preparando imagens…" : `Escolher da galeria (${anexos.length}/${MAX_IMAGENS})`}
              title={`Escolher da galeria (${anexos.length}/${MAX_IMAGENS})`}
              aria-busy={lendo || undefined}
              onClick={() => seletor.current?.click()}
              disabled={pendente || lendo || anexos.length >= MAX_IMAGENS || enquete !== null}
            >
              <IconImage size={24} /> <span className={s.anexarRotulo}>Galeria</span>
            </button>
            <button
              type="button"
              className={s.anexar}
              aria-pressed={enquete !== null}
              aria-label={enquete ? "Remover a enquete" : "Criar uma enquete"}
              title={anexos.length > 0 ? "Remova as imagens para criar uma enquete" : "Criar uma enquete"}
              onClick={() => { setTema(null); setEnquete((e) => (e ? null : rascunhoInicial(DURACAO_PADRAO))); }}
              disabled={pendente || lendo || anexos.length > 0}
              data-ativo={enquete !== null || undefined}
            >
              <IconPoll size={24} /> <span className={s.anexarRotulo}>Enquete</span>
            </button>
          </div>
          <SeletorEmoji campo={areaTexto} valor={texto} aoMudar={setTexto} desabilitado={pendente} />
          <span id="publicar-contador" className={s.contador} data-alerta={perto || undefined} aria-live="off">
            {n}/{LIMITE}
            {passou ? <span> · acima do limite</span> : perto ? <span className="sr-only"> · perto do limite</span> : null}
          </span>
          <Button type="submit" loading={pendente} disabled={vazio || passou || lendo || !online || !opcoesOk}>{online ? "Publicar" : "Sem conexão"}</Button>
        </div>
      </div>
    </form>
  );
}
