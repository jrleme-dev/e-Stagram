"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Banner, Button, Input } from "@/components/ui";
import { IconAlert, IconArrowLeft, IconCamera, IconCheck, IconClock, IconEye, IconUsers } from "@/components/ui/icons";
import { useOnline } from "@/lib/conectividade";
import { desfazerInstant, enviarInstant } from "./acoes";
import { JANELA_DESFAZER_SEG, LADO_MAXIMO_INSTANT, LIMITE_LEGENDA, type ResultadoEnvio } from "./tipos";
import s from "./instants.module.css";

const MENSAGENS: Record<Extract<ResultadoEnvio, { ok: false }>["motivo"], string> = {
  imagem: "Não foi possível usar essa foto. Tire outra.",
  legenda: `A legenda pode ter até ${LIMITE_LEGENDA} caracteres, sem caracteres de controle.`,
  sem_destinatarios: "Você ainda não tem seguidores mútuos. Um Instant só vai para quem você segue e também segue você.",
  limite: "Você chegou ao limite de Instants por enquanto. Tente de novo mais tarde.",
  indisponivel: "Não foi possível enviar agora. Tente de novo.",
};
const contar = (t: string) => Array.from(t).length;

type Etapa = "camera" | "pronta" | "enviado";
type ErroCamera = "negada" | "indisponivel" | null;

// A foto é feita na hora (câmera ao vivo). Sem galeria: o único caminho alternativo é o app de câmera do aparelho
// (input com "capture"), para quem não consegue usar a câmera do navegador ou usa só teclado. É regra de interface,
// não barreira técnica: o servidor reencoda tudo e o banco decide quem recebe.
export function CapturaInstant() {
  const online = useOnline();
  const video = useRef<HTMLVideoElement>(null);
  const fluxo = useRef<MediaStream | null>(null);
  const idEnvio = useRef<string | null>(null);
  const seletor = useRef<HTMLInputElement>(null);
  const urlPrevia = useRef<string | null>(null);
  const [etapa, setEtapa] = useState<Etapa>("camera");
  const [frontal, setFrontal] = useState(true);
  const [erroCamera, setErroCamera] = useState<ErroCamera>(null);
  const [foto, setFoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [legenda, setLegenda] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [enviado, setEnviado] = useState<{ id: string; para: number } | null>(null);
  const [restante, setRestante] = useState(JANELA_DESFAZER_SEG);
  const [desfeito, setDesfeito] = useState(false);

  const pararCamera = useCallback(() => {
    fluxo.current?.getTracks().forEach((t) => t.stop());
    fluxo.current = null;
    if (video.current) video.current.srcObject = null;
  }, []);

  // Liga a câmera enquanto a etapa for "camera". Desliga ao sair da etapa, ao trocar de câmera e ao desmontar.
  useEffect(() => {
    if (etapa !== "camera") return;
    let cancelado = false;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setErroCamera("indisponivel");
        return;
      }
      try {
        const f = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: frontal ? "user" : "environment", width: { ideal: 1280 }, height: { ideal: 1280 } },
          audio: false,
        });
        if (cancelado) {
          f.getTracks().forEach((t) => t.stop());
          return;
        }
        fluxo.current = f;
        setErroCamera(null);
        if (video.current) video.current.srcObject = f;
      } catch (e) {
        if (cancelado) return;
        setErroCamera(e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "SecurityError") ? "negada" : "indisponivel");
      }
    })();
    return () => {
      cancelado = true;
      pararCamera();
    };
  }, [etapa, frontal, pararCamera]);

  useEffect(
    () => () => {
      if (urlPrevia.current) URL.revokeObjectURL(urlPrevia.current);
    },
    [],
  );

  // Contagem do "Desfazer". O prazo real é do banco; aqui é só a interface.
  useEffect(() => {
    if (!enviado || desfeito) return;
    const t = setInterval(() => setRestante((r) => Math.max(0, r - 1)), 1000);
    return () => clearInterval(t);
  }, [enviado, desfeito]);

  function guardarFoto(blob: Blob) {
    if (urlPrevia.current) URL.revokeObjectURL(urlPrevia.current);
    const url = URL.createObjectURL(blob);
    urlPrevia.current = url;
    setFoto({ blob, url });
    setErro(null);
    idEnvio.current = crypto.randomUUID();
    setEtapa("pronta");
  }

  function tirar() {
    const v = video.current;
    if (!v || v.videoWidth === 0) return;
    const escala = Math.min(1, LADO_MAXIMO_INSTANT / Math.max(v.videoWidth, v.videoHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(v.videoWidth * escala);
    c.height = Math.round(v.videoHeight * escala);
    c.getContext("2d")?.drawImage(v, 0, 0, c.width, c.height);
    c.toBlob((b) => {
      if (!b) return setErro("Não foi possível tirar a foto. Tente de novo.");
      pararCamera();
      guardarFoto(b);
    }, "image/jpeg", 0.85);
  }

  function dosArquivo(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (f && f.type.startsWith("image/")) {
      pararCamera();
      guardarFoto(f);
    }
  }

  function refazer() {
    setFoto(null);
    setErro(null);
    setEtapa("camera");
  }

  async function enviar() {
    if (!foto || enviando || !idEnvio.current) return;
    setEnviando(true);
    setErro(null);
    const fd = new FormData();
    fd.set("id", idEnvio.current);
    fd.set("foto", foto.blob, "instant.jpg");
    fd.set("legenda", legenda);
    const r = await enviarInstant(fd).catch(() => ({ ok: false as const, motivo: "indisponivel" as const }));
    setEnviando(false);
    if (!r.ok) {
      setErro(MENSAGENS[r.motivo]);
      return;
    }
    if (urlPrevia.current) URL.revokeObjectURL(urlPrevia.current);
    urlPrevia.current = null;
    setFoto(null);
    setLegenda("");
    setRestante(JANELA_DESFAZER_SEG);
    setEnviado({ id: r.id, para: r.destinatarios });
    setEtapa("enviado");
  }

  async function desfazer() {
    if (!enviado) return;
    const r = await desfazerInstant(enviado.id).catch(() => ({ ok: false }));
    if (r.ok) setDesfeito(true);
    else setErro("Não deu para desfazer: alguém já abriu ou o prazo acabou.");
  }

  const passo = etapa === "camera" ? 1 : etapa === "pronta" && !enviando ? 2 : 3;
  const Etapas = (
    <ol className={s.etapas} aria-label="Etapas do envio">
      {[["Capturar", 1], ["Revisar", 2], ["Enviar", 3]].map(([rotulo, n], k) => (
        <li key={n} aria-current={passo === n && etapa !== "enviado" ? "step" : undefined} data-feita={passo > (n as number) || (etapa === "enviado" && !desfeito) ? "" : undefined}>
          {k > 0 ? <b aria-hidden="true" /> : null}
          <i>{passo > (n as number) || (etapa === "enviado" && !desfeito) ? "✓" : n}</i>
          {rotulo}
        </li>
      ))}
    </ol>
  );
  const Regras = (
    <>
      <div className={s.fato}><IconUsers size={20} /><div><strong>Seguidores mútuos</strong><p>O envio é automático para quem você segue e também segue você.</p></div></div>
      <div className={s.fato}><IconEye size={20} /><div><strong>Uma única vez</strong><p>Cada destinatário pode abrir apenas uma vez.</p></div></div>
      <div className={s.fato}><IconClock size={20} /><div><strong>Até 24 horas</strong><p>Os Instants não ficam em um álbum ou histórico permanente.</p></div></div>
    </>
  );
  const Voltar = enviando ? (
    <span className={s.voltar} aria-disabled="true" style={{ opacity: 0.6 }}><IconArrowLeft size={20} />Voltar aos Instants</span>
  ) : (
    <Link href="/instants" className={s.voltar}><IconArrowLeft size={20} />Voltar aos Instants</Link>
  );

  if (etapa === "enviado" && enviado) {
    return (
      <div className={s.fluxo}>
        {Voltar}
        {Etapas}
        <div className={s.centro}>
          <section className={`${s.painel} ${s.confirmacao}`} aria-labelledby="titulo-enviado">
            <span className={s.icone} data-sucesso=""><IconCheck size={24} /></span>
            <h1 id="titulo-enviado">{desfeito ? "Instant desfeito" : "Instant enviado"}</h1>
            <p role="status">
              {desfeito
                ? "Ninguém chegou a ver. A foto foi descartada."
                : `Enviado para ${enviado.para} ${enviado.para === 1 ? "pessoa" : "pessoas"}. Cada uma vê uma única vez e some em 24 horas.`}
            </p>
            {!desfeito && restante > 0 ? (
              <Button variant="secondary" onClick={() => void desfazer()}>Desfazer ({restante} s)</Button>
            ) : null}
            {erro ? <p className={s.erro} role="alert">{erro}</p> : null}
            <div className={s.decisao}>
              <Link href="/feed" className={s.linkBotao}>Voltar ao início</Link>
              <Link href="/instants" className={`${s.linkBotao} ${s.primario}`}>Ver meus Instants</Link>
            </div>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className={s.fluxo}>
      {Voltar}
      <div>
        <h1 id="titulo-captura" className={s.tituloPagina}>Novo Instant</h1>
        <p className={s.descPagina}>Tire uma foto agora, revise e envie. Não há galeria, vídeo nem escolha de destinatários.</p>
      </div>
      {Etapas}
      {!online ? <Banner tom="offline">Sem conexão. Você pode tirar a foto, mas só consegue enviar online.</Banner> : null}

      <div className={s.dividido}>
        <section className={`${s.painel} ${s.quadro}`} aria-label={etapa === "camera" ? "Captura" : "Revisão"}>
          {etapa === "camera" ? (
            erroCamera ? (
              <div className={s.aviso} role="alert">
                <IconAlert size={20} />
                <p>
                  {erroCamera === "negada"
                    ? "A câmera está bloqueada para este site. Libere nas permissões do navegador ou use o app de câmera do aparelho."
                    : "Este aparelho ou navegador não deixa usar a câmera aqui. Use o app de câmera do aparelho."}
                </p>
              </div>
            ) : (
              <div className={s.visor}>
                {/* Sem áudio nem arquivo: é só o fluxo da câmera. O espelhamento da prévia é só visual; a foto enviada não é espelhada. */}
                <video ref={video} autoPlay playsInline muted aria-label="Prévia da câmera" className={s.video} data-frontal={frontal ? "" : undefined} />
              </div>
            )
          ) : foto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={foto.url} alt="Foto que será enviada" className={s.previa} />
          ) : null}
          {etapa === "camera" ? (
            <div className={s.barraCaptura}>
              <Button onClick={tirar} disabled={!!erroCamera}><IconCamera size={20} />&nbsp;Tirar foto</Button>
              <Button variant="secondary" onClick={() => setFrontal((f) => !f)} disabled={!!erroCamera}>Trocar de câmera</Button>
              <Button variant="secondary" onClick={() => seletor.current?.click()}>Usar o app de câmera</Button>
              <input ref={seletor} type="file" accept="image/*" capture={frontal ? "user" : "environment"} hidden onChange={dosArquivo} aria-label="Foto do app de câmera" />
            </div>
          ) : null}
        </section>

        <aside className={`${s.painel} ${s.lateral}`} aria-label={etapa === "camera" ? "Regras do Instant" : "Legenda e envio"}>
          {etapa === "camera" ? (
            Regras
          ) : (
            <>
              <Input
                label="Legenda (opcional)"
                value={legenda}
                onChange={(e) => setLegenda(e.target.value)}
                maxLength={LIMITE_LEGENDA * 2}
                autoComplete="off"
                disabled={enviando}
                error={contar(legenda) > LIMITE_LEGENDA ? `Até ${LIMITE_LEGENDA} caracteres.` : undefined}
                hint={`${contar(legenda)}/${LIMITE_LEGENDA}`}
              />
              {erro ? <p className={s.erro} role="alert">{erro}</p> : null}
              <div className={s.acoesCheias}>
                <Button onClick={() => void enviar()} loading={enviando} disabled={!online || contar(legenda) > LIMITE_LEGENDA}>{erro ? "Tentar enviar de novo" : "Enviar Instant"}</Button>
                <Button variant="secondary" onClick={refazer} disabled={enviando}>Tirar outra foto</Button>
              </div>
              {Regras}
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
