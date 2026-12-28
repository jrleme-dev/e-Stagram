"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button, Input, Select } from "@/components/ui";
import { IconAlert, IconCheck } from "@/components/ui/icons";
import { criarRascunho, lerPdfEdicao, type Motivo, type ResultadoLeituraPdf } from "./acoes";
import { dataDoNomeDeArquivo } from "./pdf/resultado";
import { MENSAGEM_ERRO_PDF, type CodigoErroPdf } from "./pdf/modelo";
import { hojeEmBrasilia, somarDias, type TipoEdicao } from "./tipos";
import s from "./agenda.module.css";

const MENSAGEM: Partial<Record<Motivo, string>> = {
  sem_permissao: "Você não tem permissão de editor da Agenda.",
  data_invalida: "A data precisa estar entre os últimos 30 dias e amanhã.",
  limite: "Limite de rascunhos ou de edições do dia atingido. Publique ou exclua algum antes.",
  invalido: "Confira o tipo, a data e o título.",
};

const LIMITE_MB = 4;
type Lido = Extract<ResultadoLeituraPdf, { ok: true }>;

function mensagemLeitura(r: Extract<ResultadoLeituraPdf, { ok: false }>): string {
  if (r.mensagem) return r.mensagem;
  if (r.motivo in MENSAGEM_ERRO_PDF) return MENSAGEM_ERRO_PDF[r.motivo as CodigoErroPdf];
  if (r.motivo === "limite") return "Limite de 10 leituras de PDF por hora atingido. Tente mais tarde ou preencha na conferência.";
  return MENSAGEM[r.motivo as Motivo] ?? "Não foi possível ler o PDF agora.";
}

export function NovaEdicao({ previa = false }: { previa?: boolean }) {
  const router = useRouter();
  const hoje = hojeEmBrasilia();
  const [tipo, setTipo] = useState<TipoEdicao>("diaria");
  const [data, setData] = useState(hoje);
  const [titulo, setTitulo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [lido, setLido] = useState<Lido | null>(null);
  const campoArquivo = useRef<HTMLInputElement>(null);

  function escolherArquivo(f: File | null) {
    setErro(null);
    if (f && f.size > LIMITE_MB * 1024 * 1024) {
      setArquivo(null);
      if (campoArquivo.current) campoArquivo.current.value = "";
      setErro(`O PDF passa de ${LIMITE_MB} MB. Reduza o arquivo ou preencha a edição na conferência.`);
      return;
    }
    setArquivo(f);
    // Conveniência: a data costuma estar no nome ("21_de_dezembro_de_2026.pdf"). O servidor confere de novo dentro do PDF.
    const d = f ? dataDoNomeDeArquivo(f.name) : null;
    if (d && d >= somarDias(hoje, -29) && d <= somarDias(hoje, 1)) setData(d);
  }

  async function criar(e: React.FormEvent) {
    e.preventDefault();
    if (previa) {
      router.push("/agenda-previa?vista=leitura");
      return;
    }
    setEnviando(true);
    setErro(null);
    if (arquivo) {
      const formulario = new FormData();
      formulario.set("tipo", tipo);
      formulario.set("data", data);
      formulario.set("titulo", titulo);
      formulario.set("arquivo", arquivo);
      const lida = await lerPdfEdicao(formulario).catch(() => null);
      setEnviando(false);
      if (lida?.ok) {
        setLido(lida);
        return;
      }
      setErro(lida ? mensagemLeitura(lida) : "Não foi possível ler o PDF agora. Preencha a edição na conferência.");
      return;
    }
    const r = await criarRascunho({ tipo, data, titulo }).catch(() => null);
    if (r?.ok) {
      router.push(`/agenda/editor/${r.id}`);
      return;
    }
    setEnviando(false);
    setErro(r ? (MENSAGEM[r.motivo] ?? "Não foi possível criar o rascunho agora.") : "Não foi possível criar o rascunho agora.");
  }

  if (lido) return <ResultadoDaLeitura lido={lido} />;

  return (
    <form className={s.painel} onSubmit={(e) => void criar(e)} aria-labelledby="nova-titulo">
      <h2 id="nova-titulo">Nova edição</h2>
      {previa ? <p className={s.mudo}>Prévia com dados de exemplo. O arquivo não será enviado e nenhum rascunho será criado.</p> : null}
      <div className={s.campos}>
        <Select label="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value as TipoEdicao)}>
          <option value="diaria">Agenda Diária</option>
          <option value="especial">Agenda Especial</option>
        </Select>
        <Input label="Data da edição" type="date" value={data} min={somarDias(hoje, -29)} max={somarDias(hoje, 1)} onChange={(e) => setData(e.target.value)} required />
        {tipo === "especial" ? (
          <Input label="Título" value={titulo} maxLength={160} onChange={(e) => setTitulo(e.target.value)} required hint="Ex.: PL 8085/2026. O título da Especial é digitado por você." />
        ) : null}
        <div className={s.arquivoPdf}>
          <label htmlFor="agenda-pdf">PDF da edição (opcional)</label>
          <input
            ref={campoArquivo} id="agenda-pdf" type="file" accept="application/pdf,.pdf"
            onChange={(e) => escolherArquivo(e.target.files?.[0] ?? null)}
          />
          <span className={s.mudo}>
            Com o PDF, o texto, as notícias, os links e o quiz são lidos automaticamente (até {LIMITE_MB} MB e 12 páginas; sem PDF, você preenche na conferência).
            Nada vai ao ar antes de você conferir e publicar. O PDF não é guardado.
          </span>
        </div>
        <p role="alert" className={erro ? s.erro : "sr-only"}>{erro ?? ""}</p>
        <div><Button type="submit" loading={enviando}>{arquivo ? "Ler PDF e criar rascunho" : "Criar rascunho"}</Button></div>
      </div>
    </form>
  );
}

export function ResultadoDaLeitura({ lido, previa = false }: { lido: Lido; previa?: boolean }) {
  const router = useRouter();
  const r = lido.resumo;
  const partes = [
    r.noticias + r.saude + r.outros > 0 ? `${r.noticias + r.saude + r.outros} notícia${r.noticias + r.saude + r.outros === 1 ? "" : "s"} (${r.links} com link${r.destaques > 0 ? `, ${r.destaques} em destaque` : ""})` : null,
    r.paragrafos > 0 ? `${r.paragrafos} parágrafo${r.paragrafos === 1 ? "" : "s"}` : null,
    r.blocos > 0 ? `${r.blocos} bloco${r.blocos === 1 ? "" : "s"}` : null,
    r.quiz ? (r.gabarito ? "quiz com gabarito" : "quiz sem gabarito") : null,
  ].filter((x): x is string => x !== null);
  return (
    <section className={s.painel} aria-labelledby="leitura-titulo">
      <h2 id="leitura-titulo">PDF lido</h2>
      <p className={s.leituraOk} role="status">
        <IconCheck size={20} /> <span>{r.paginas} página{r.paginas === 1 ? "" : "s"} lida{r.paginas === 1 ? "" : "s"}: {partes.length > 0 ? partes.join(", ") : "nenhum conteúdo reconhecido"}.
        {previa ? "Resultado simulado. Nenhum rascunho foi criado." : "O rascunho foi criado e só vai ao ar quando você publicar."}</span>
      </p>
      {lido.alertas.length > 0 ? (
        <ul className={s.pendencias} aria-label="Pontos para conferir">
          {lido.alertas.map((a, i) => (
            <li key={i} className={a.nivel === "atencao" ? s.pendAviso : undefined}><IconAlert size={20} /><span>{a.texto}</span></li>
          ))}
        </ul>
      ) : null}
      <div className={s.acoesLeitura}><Button onClick={() => router.push(previa ? "/agenda-previa" : `/agenda/editor/${lido.id}`)}>{previa ? "Voltar à prévia" : "Abrir conferência"}</Button></div>
    </section>
  );
}
