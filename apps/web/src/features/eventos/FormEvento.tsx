"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Dialog, Input, Textarea, useToast } from "@/components/ui";
import { reduzirImagem, tipoAceito } from "@/features/publicar/reduzir";
import { criarEvento, editarEvento } from "./acoes";
import { dataSP, LIMITES, partesDoInstante, rotuloQuando, validarForm, type CamposForm, type ErrosForm, type Evento } from "./tipos";
import s from "./eventos.module.css";

const VAZIO: CamposForm = { titulo: "", descricao: "", diaInteiro: false, dataInicio: "", horaInicio: "", dataFim: "", horaFim: "", local: "", endereco: "", link: "" };

function camposDe(e: Evento): CamposForm {
  const i = partesDoInstante(e.inicio);
  const f = e.fim ? partesDoInstante(e.fim) : { data: "", hora: "" };
  return {
    titulo: e.titulo, descricao: e.descricao, diaInteiro: e.diaInteiro, dataInicio: i.data, horaInicio: e.diaInteiro ? "" : i.hora,
    dataFim: f.data, horaFim: e.diaInteiro ? "" : f.hora, local: e.local, endereco: e.endereco ?? "", link: e.link ?? "",
  };
}

type Props = { evento?: Evento; capaAtualUrl?: string };

/** Formulário de criar/editar evento. A validação daqui é só conforto; o banco valida tudo de novo. */
export function FormEvento({ evento, capaAtualUrl }: Props) {
  const router = useRouter();
  const { avisar } = useToast();
  const inicial = useMemo(() => (evento ? camposDe(evento) : VAZIO), [evento]);
  const [c, setC] = useState<CamposForm>(inicial);
  const [erros, setErros] = useState<ErrosForm>({});
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [idPost] = useState(() => crypto.randomUUID());
  const [capa, setCapa] = useState<{ blob: Blob; url: string } | null>(null);
  const [removerCapa, setRemoverCapa] = useState(false);
  const [alt, setAlt] = useState(evento?.capa?.alt ?? "");
  const [erroCapa, setErroCapa] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [confirmar, setConfirmar] = useState<null | { inicio: string; fim: string | null }>(null);
  const [descartar, setDescartar] = useState(false);
  const urlAtual = useRef<string | null>(null);
  const hoje = dataSP(new Date().toISOString());

  useEffect(() => () => { if (urlAtual.current) URL.revokeObjectURL(urlAtual.current); }, []);

  const sujo = JSON.stringify(c) !== JSON.stringify(inicial) || capa !== null || removerCapa || alt !== (evento?.capa?.alt ?? "");
  useEffect(() => {
    if (!sujo) return;
    const aviso = (ev: BeforeUnloadEvent) => ev.preventDefault();
    window.addEventListener("beforeunload", aviso);
    return () => window.removeEventListener("beforeunload", aviso);
  }, [sujo]);

  const set = <K extends keyof CamposForm>(k: K, v: CamposForm[K]) => setC((x) => ({ ...x, [k]: v }));

  async function escolherCapa(arquivo: File | undefined) {
    setErroCapa(null);
    if (!arquivo) return;
    if (!tipoAceito(arquivo)) return setErroCapa("Use uma imagem JPEG, PNG ou WebP.");
    const r = await reduzirImagem(arquivo);
    if (!r) return setErroCapa("Não foi possível usar esta imagem. Tente outra.");
    if (urlAtual.current) URL.revokeObjectURL(urlAtual.current);
    urlAtual.current = r.url;
    setCapa(r);
    setRemoverCapa(false);
  }

  function revisar(ev: React.FormEvent) {
    ev.preventDefault();
    setErroGeral(null);
    const v = validarForm(c, new Date());
    if (!v.ok) {
      setErros(v.erros);
      return;
    }
    setErros({});
    if (evento) void enviar(v.inicio, v.fim);
    else setConfirmar({ inicio: v.inicio, fim: v.fim });
  }

  async function enviar(inicio: string, fim: string | null) {
    setOcupado(true);
    setErroGeral(null);
    const fd = new FormData();
    fd.set("titulo", c.titulo.trim());
    fd.set("descricao", c.descricao.trim());
    fd.set("local", c.local.trim());
    fd.set("endereco", c.endereco.trim());
    fd.set("link", c.link.trim());
    fd.set("inicio", inicio);
    fd.set("fim", fim ?? "");
    fd.set("diaInteiro", c.diaInteiro ? "1" : "0");
    fd.set("alt", alt.trim());
    if (capa) fd.set("capa", new File([capa.blob], "capa.jpg", { type: "image/jpeg" }));
    if (removerCapa) fd.set("removerCapa", "1");
    let r;
    if (evento) r = await editarEvento(evento.id, fd).catch(() => null);
    else { fd.set("id", idPost); r = await criarEvento(fd).catch(() => null); }
    setOcupado(false);
    setConfirmar(null);
    if (!r) return setErroGeral("Não foi possível agora. Tente de novo em instantes.");
    if (!r.ok) return setErroGeral(r.mensagem);
    avisar(evento ? "Evento atualizado." : "Evento publicado no feed Geral.");
    router.replace(`/eventos/${r.id}`);
    router.refresh();
  }

  const previa = capa?.url ?? (!removerCapa ? capaAtualUrl : undefined);

  return (
    <form className={s.form} onSubmit={revisar} noValidate aria-label={evento ? "Editar evento" : "Novo evento"}>
      <section className={s.secao}>
        <h2>O evento</h2>
        <Input label="Título" value={c.titulo} maxLength={LIMITES.titulo} onChange={(e) => set("titulo", e.target.value)} error={erros.titulo} required />
        <Textarea
          label="Descrição (opcional)" value={c.descricao} rows={5} maxLength={LIMITES.descricao} onChange={(e) => set("descricao", e.target.value)}
          error={erros.descricao} counter={<span className={s.mudo}>{Array.from(c.descricao).length}/{LIMITES.descricao}</span>}
        />
        <Input label="Local" value={c.local} maxLength={LIMITES.local} onChange={(e) => set("local", e.target.value)} error={erros.local} required />
        <Input
          label="Endereço (opcional)" autoComplete="street-address" value={c.endereco} maxLength={LIMITES.endereco} onChange={(e) => set("endereco", e.target.value)}
          error={erros.endereco} hint="Rua, número, bairro e cidade. Quem abrir o evento verá o botão “Abrir no mapa”."
        />
        <Input
          label="Link (opcional)" type="url" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={c.link} maxLength={LIMITES.link}
          onChange={(e) => set("link", e.target.value)} error={erros.link} hint="Só endereços https://, por exemplo uma sala de reunião online."
        />
      </section>

      <section className={s.secao}>
        <h2>Data e hora</h2>
        <label className={s.interruptor}>
          <input type="checkbox" checked={c.diaInteiro} onChange={(e) => set("diaInteiro", e.target.checked)} />
          Dia inteiro
        </label>
        <div className={s.linha2}>
          <Input label="Data de início" type="date" min={hoje} value={c.dataInicio} onChange={(e) => set("dataInicio", e.target.value)} error={erros.inicio} required />
          {!c.diaInteiro ? <Input label="Hora de início" type="time" value={c.horaInicio} onChange={(e) => set("horaInicio", e.target.value)} required /> : <span />}
        </div>
        <div className={s.linha2}>
          <Input
            label={c.diaInteiro ? "Último dia (opcional)" : "Data de término (opcional)"} type="date" min={c.dataInicio || hoje}
            value={c.dataFim} onChange={(e) => set("dataFim", e.target.value)} error={erros.fim}
          />
          {!c.diaInteiro ? <Input label="Hora de término (opcional)" type="time" value={c.horaFim} onChange={(e) => set("horaFim", e.target.value)} /> : <span />}
        </div>
        <p className={s.mudo}>Horário de Brasília. Sem término, o evento termina quando começa.</p>
      </section>

      <section className={s.secao}>
        <h2>Capa (opcional)</h2>
        {previa ? (
          // eslint-disable-next-line @next/next/no-img-element -- prévia local (blob) ou URL assinada
          <img className={s.previa} src={previa} alt="Prévia da capa" />
        ) : null}
        <div className={s.formAcoes}>
          <label className={s.botao} style={{ cursor: "pointer" }}>
            {previa ? "Trocar imagem" : "Escolher imagem"}
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { void escolherCapa(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
          {previa ? (
            <button type="button" className={s.botao} onClick={() => { setCapa(null); setRemoverCapa(true); }}>Remover capa</button>
          ) : null}
        </div>
        {previa ? <Input label="Descrição da imagem (acessibilidade)" value={alt} maxLength={200} onChange={(e) => setAlt(e.target.value)} /> : null}
        {erroCapa ? <p className={s.erro} role="alert">{erroCapa}</p> : null}
      </section>

      {erroGeral ? <p className={s.erro} role="alert">{erroGeral}</p> : null}
      <div className={s.formAcoes}>
        <Button type="submit" loading={ocupado}>{evento ? "Salvar alterações" : "Revisar e publicar"}</Button>
        <Button variant="ghost" onClick={() => (sujo ? setDescartar(true) : router.back())} disabled={ocupado}>Cancelar</Button>
      </div>

      <Dialog
        aberto={confirmar !== null}
        onFechar={() => !ocupado && setConfirmar(null)}
        titulo="Publicar este evento?"
        acoes={
          <>
            <Button variant="ghost" onClick={() => setConfirmar(null)} disabled={ocupado}>Voltar</Button>
            <Button onClick={() => confirmar && void enviar(confirmar.inicio, confirmar.fim)} loading={ocupado}>Publicar</Button>
          </>
        }
      >
        <p className={s.texto}><strong>{c.titulo.trim()}</strong></p>
        <p className={s.texto}>{confirmar ? rotuloQuando({ inicio: confirmar.inicio, fim: confirmar.fim, diaInteiro: c.diaInteiro }) : ""} · {c.local.trim()}</p>
        <p className={s.mudo} style={{ marginTop: 8 }}>Todos os membros verão o evento e um post no feed Geral. Ninguém é notificado agora: só quem marcar “Lembrar-me”.</p>
      </Dialog>

      <Dialog
        aberto={descartar}
        onFechar={() => setDescartar(false)}
        titulo="Descartar alterações?"
        acoes={
          <>
            <Button variant="ghost" onClick={() => setDescartar(false)}>Continuar editando</Button>
            <Button variant="danger" onClick={() => router.back()}>Descartar</Button>
          </>
        }
      >
        <p className={s.texto}>O que você preencheu não será salvo.</p>
      </Dialog>
    </form>
  );
}
