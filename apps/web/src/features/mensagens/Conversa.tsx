"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Avatar, Button, Dialog, MenuAcoes, Spinner } from "@/components/ui";
import { DialogoDenuncia } from "@/features/governanca/BotaoDenunciar";
import { useOnline } from "@/lib/conectividade";
import {
  apagarMensagem, bloquearPerfil, carregarAntes, denunciarMensagem, editarMensagem, enviarMensagem, marcarLida, ocultarConversa, silenciarConversa, sondarConversa,
} from "./acoes";
import { useListaOcultas } from "./ListaOcultas";
import { useMensagensNaoLidas } from "./ContadorMensagens";
import {
  FRASE_ERRO, LIMITE_TEXTO, TAMANHO_PAGINA, intervaloConversa, marcasDe, mesclar, podeEditar, textoMensagem,
  type EstadoConversaView, type MensagemView,
} from "./tipos";
import s from "./mensagens.module.css";

const FUSO = "America/Sao_Paulo";
const hora = (iso: string) => new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: FUSO }).format(new Date(iso));

type Props = { conversaId: string; estado: EstadoConversaView; iniciais: MensagemView[]; temMaisInicial: boolean };

export function Conversa({ conversaId, estado, iniciais, temMaisInicial }: Props) {
  const online = useOnline();
  const roteador = useRouter();
  const { atualizar: atualizarMenu } = useMensagensNaoLidas();
  const { ocultar, restaurar } = useListaOcultas();
  const [msgs, setMsgs] = useState<MensagemView[]>(iniciais);
  const [temMais, setTemMais] = useState(temMaisInicial);
  const [pode, setPode] = useState(estado.podeEnviar);
  const [indisponivel, setIndisponivel] = useState(estado.indisponivel);
  const [silenciada, setSilenciada] = useState(estado.silenciada);
  const [lidoAte, setLidoAte] = useState<number | null>(estado.outroLidoAte);
  const [texto, setTexto] = useState("");
  const [respondendo, setRespondendo] = useState<MensagemView | null>(null);
  const [editando, setEditando] = useState<MensagemView | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [carregandoAntes, setCarregandoAntes] = useState(false);
  const [denunciando, setDenunciando] = useState<MensagemView | null>(null);
  const [confirmar, setConfirmar] = useState<"bloquear" | "ocultar" | null>(null);
  const [agindo, setAgindo] = useState(false);
  // Relógio da tela (para a janela de 30 min de edição); atualizado fora da renderização.
  const [agora, setAgora] = useState(() => Date.now());

  // Estado mais recente para o laço de sondagem (atualizado em efeitos, nunca durante a renderização).
  const ref = useRef({ msgs: iniciais, ultimaNovidade: 0 });
  const fim = useRef<HTMLLIElement>(null);
  const campo = useRef<HTMLTextAreaElement>(null);
  // Responder e Editar levam o cursor para o campo (no fim do texto, depois que o valor novo entra).
  const focarCampo = useCallback(() => {
    requestAnimationFrame(() => {
      const el = campo.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    });
  }, []);
  const ultimoLido = useRef(estado.naoLidas > 0 ? -1 : 0);

  useEffect(() => {
    ref.current.msgs = msgs;
  }, [msgs]);

  useEffect(() => {
    const id = setInterval(() => setAgora(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  const aplicar = useCallback((novas: MensagemView[]) => {
    if (novas.length === 0) return;
    ref.current.ultimaNovidade = Date.now();
    setMsgs((atual) => mesclar(atual, novas));
  }, []);

  const sondar = useCallback(async () => {
    const { depois, desde } = marcasDe(ref.current.msgs);
    const r = await sondarConversa(conversaId, depois, desde).catch(() => null);
    if (!r || !r.ok) return;
    aplicar(r.itens);
    if (r.estado) {
      setPode(r.estado.podeEnviar);
      setIndisponivel(r.estado.indisponivel);
      setLidoAte(r.estado.outroLidoAte);
    }
  }, [aplicar, conversaId]);

  // Sondagem adaptativa: 3 s com novidade recente, até 10 s parada; pausa com a aba escondida; retoma ao voltar.
  useEffect(() => {
    let parado = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    ref.current.ultimaNovidade = Date.now();
    const agendar = () => {
      if (parado) return;
      const ms = intervaloConversa({ visivel: document.visibilityState === "visible", msSemNovidade: Date.now() - ref.current.ultimaNovidade });
      if (ms === null) return;
      timer = setTimeout(async () => {
        if (navigator.onLine) await sondar();
        agendar();
      }, ms);
    };
    const visivel = () => {
      clearTimeout(timer);
      if (document.visibilityState === "visible") {
        ref.current.ultimaNovidade = Date.now();
        void sondar().finally(agendar);
      }
    };
    document.addEventListener("visibilitychange", visivel);
    agendar();
    return () => {
      parado = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", visivel);
    };
  }, [sondar]);

  // Marca como lida a última mensagem recebida que ficou à vista (e atualiza o contador do menu).
  const ultimaRecebida = [...msgs].reverse().find((m) => !m.minha && !m.pendente)?.id ?? 0;
  useEffect(() => {
    if (ultimaRecebida <= 0 || ultimaRecebida === ultimoLido.current) return;
    if (document.visibilityState !== "visible") return;
    ultimoLido.current = ultimaRecebida;
    void marcarLida(conversaId, ultimaRecebida).then(() => atualizarMenu()).catch(() => {});
  }, [ultimaRecebida, conversaId, atualizarMenu]);

  // Mantém o fim da conversa à vista quando chega ou é enviada uma mensagem.
  const total = msgs.length;
  useEffect(() => {
    fim.current?.scrollIntoView({ block: "end" });
  }, [total]);

  async function mais() {
    const primeira = msgs.find((m) => !m.pendente);
    if (!primeira || carregandoAntes) return;
    setCarregandoAntes(true);
    const r = await carregarAntes(conversaId, primeira.id).catch(() => null);
    if (r?.ok) {
      setMsgs((atual) => mesclar(atual, r.itens));
      setTemMais(r.temMais);
    } else setErro(FRASE_ERRO.rede);
    setCarregandoAntes(false);
  }

  async function enviar() {
    const t = textoMensagem(texto);
    if (!t || enviando || !online) return;
    setEnviando(true);
    setErro(null);
    if (editando) {
      const r = await editarMensagem(editando.id, t).catch(() => ({ ok: false as const, motivo: "rede" as const }));
      if (r.ok) {
        setEditando(null);
        setTexto("");
        await sondar();
      } else setErro(FRASE_ERRO[r.motivo]);
      setEnviando(false);
      return;
    }
    // O id vem da tela: repetir o envio (rede ruim, toque duplo) nunca duplica a mensagem no banco.
    const idCliente = crypto.randomUUID();
    const tempId = -Date.now();
    const agora = new Date().toISOString();
    setMsgs((atual) => mesclar(atual, [{
      id: tempId, minha: true, texto: t, respostaA: respondendo?.id ?? null, respostaTexto: respondendo?.texto ?? null, respostaRemovida: false,
      criadaEm: agora, editadaEm: null, removidaEm: null, atualizadaEm: agora, pendente: true, idCliente,
    }]));
    const resposta = respondendo;
    const r = await enviarMensagem(conversaId, idCliente, t, resposta?.id ?? null).catch(() => ({ ok: false as const, motivo: "rede" as const }));
    setMsgs((atual) => atual.filter((m) => m.id !== tempId));
    if (r.ok) {
      setTexto("");
      setRespondendo(null);
      ref.current.ultimaNovidade = Date.now();
      await sondar();
    } else {
      setErro(FRASE_ERRO[r.motivo]);
    }
    setEnviando(false);
  }

  async function apagar(m: MensagemView) {
    setErro(null);
    const r = await apagarMensagem(m.id).catch(() => ({ ok: false as const, motivo: "rede" as const }));
    if (r.ok) await sondar();
    else setErro(FRASE_ERRO[r.motivo]);
  }

  async function alternarSilencio() {
    const r = await silenciarConversa(conversaId, !silenciada).catch(() => null);
    if (r?.ok) {
      setSilenciada(!silenciada);
      void atualizarMenu();
    } else setErro(FRASE_ERRO.rede);
  }

  async function confirmarAcao() {
    if (!confirmar || agindo) return;
    const acao = confirmar;
    setAgindo(true);
    // Otimista: a conversa some da lista e a tela volta para ela no mesmo instante; o servidor confirma em seguida.
    ocultar(conversaId);
    setConfirmar(null);
    roteador.push("/mensagens");
    const r = acao === "bloquear" && estado.outroId ? await bloquearPerfil(estado.outroId) : acao === "ocultar" ? await ocultarConversa(conversaId) : null;
    setAgindo(false);
    if (r?.ok) {
      void atualizarMenu();
    } else {
      restaurar(conversaId);
      roteador.push(`/mensagens/${conversaId}`);
      setErro(r && !r.ok ? FRASE_ERRO[r.motivo] : FRASE_ERRO.rede);
    }
  }

  const n = Array.from(texto).length;
  const nome = estado.nome ?? "Conta indisponível";
  const itensMenu = [
    { rotulo: silenciada ? "Reativar avisos" : "Silenciar conversa", aoSelecionar: () => void alternarSilencio() },
    { rotulo: "Apagar conversa para mim", aoSelecionar: () => setConfirmar("ocultar"), perigo: true },
    ...(estado.outroId && !indisponivel ? [{ rotulo: `Bloquear ${nome}`, aoSelecionar: () => setConfirmar("bloquear"), perigo: true }] : []),
  ];

  return (
    <div className={s.conversa}>
      <div className={s.cabeca}>
        <Link href="/mensagens" className={s.voltar} aria-label="Voltar para as conversas">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
        </Link>
        {estado.usuario ? (
          <Link href={`/u/${estado.usuario}`}>
            <Avatar nome={nome} size={40} usuario={estado.usuario} perfilId={estado.outroId ?? undefined} />
            <span className={s.cabecaTexto}>
              <span className={s.cabecaNome}>{nome}</span>
              <span className={s.mini}>@{estado.usuario}</span>
            </span>
          </Link>
        ) : (
          <span className={s.cabecaNome}>Conta indisponível</span>
        )}
        <span className={s.espaco} />
        {silenciada ? <span className={s.mini}>Silenciada</span> : null}
        <MenuAcoes label="Opções da conversa" itens={itensMenu} />
      </div>

      <ul className={s.mensagens} aria-label="Mensagens" aria-live="polite">
        {temMais || msgs.length >= TAMANHO_PAGINA ? (
          <li>{temMais ? <Button variant="ghost" onClick={() => void mais()} loading={carregandoAntes}>Ver mensagens anteriores</Button> : null}</li>
        ) : null}
        {msgs.map((m) => {
          const apagada = Boolean(m.removidaEm);
          const visto = m.minha && !m.pendente && lidoAte !== null && m.id <= lidoAte && !apagada;
          return (
            <li key={m.id} className={`${s.balao} ${m.minha ? s.minha : s.outra} ${apagada ? s.apagada : ""}`}>
              {m.respostaA !== null && !apagada ? (
                <span className={s.citacao}>{m.respostaRemovida ? "Mensagem apagada" : m.respostaTexto ?? "Mensagem"}</span>
              ) : null}
              {apagada ? "Mensagem apagada" : m.texto}
              <span className={s.meta}>
                {m.editadaEm && !apagada ? <span>editada</span> : null}
                <time dateTime={m.criadaEm}>{hora(m.criadaEm)}</time>
                {m.pendente ? <span>enviando…</span> : null}
                {visto ? <span>visto</span> : null}
              </span>
              {!apagada && !m.pendente ? (
                <span className={s.acoesMsg}>
                  {pode ? <button type="button" className={s.linkAcao} onClick={() => { setEditando(null); setRespondendo(m); focarCampo(); }}>Responder</button> : null}
                  {podeEditar(m, agora) ? <button type="button" className={s.linkAcao} onClick={() => { setRespondendo(null); setEditando(m); setTexto(m.texto ?? ""); focarCampo(); }}>Editar</button> : null}
                  {m.minha ? <button type="button" className={s.linkAcao} onClick={() => void apagar(m)}>Apagar para todos</button> : null}
                  {!m.minha ? <button type="button" className={s.linkAcao} onClick={() => setDenunciando(m)}>Denunciar</button> : null}
                </span>
              ) : null}
            </li>
          );
        })}
        <li ref={fim} aria-hidden="true" />
      </ul>

      <div className={s.rodape}>
        {erro ? <p className={s.erro} role="alert">{erro}</p> : null}
        {pode && !indisponivel ? (
          <>
            {respondendo || editando ? (
              <div className={s.respondendo}>
                <span>{editando ? "Editando mensagem" : `Respondendo: ${respondendo?.texto ?? ""}`.slice(0, 120)}</span>
                <Button variant="ghost" onClick={() => { setRespondendo(null); setEditando(null); setTexto(""); }}>Cancelar</Button>
              </div>
            ) : null}
            <form className={s.campo} onSubmit={(e) => { e.preventDefault(); void enviar(); }}>
              <label htmlFor="texto-mensagem" className="sr-only">Mensagem para {nome}</label>
              <textarea
                id="texto-mensagem"
                ref={campo}
                className={s.entrada}
                rows={1}
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void enviar(); } }}
                placeholder={online ? "Escreva uma mensagem" : "Sem internet: não dá para enviar agora"}
                disabled={!online}
                maxLength={LIMITE_TEXTO * 2}
                aria-describedby="contador-mensagem"
              />
              <button type="submit" className={s.enviar} aria-label={editando ? "Salvar mensagem" : "Enviar mensagem"} aria-busy={enviando || undefined} disabled={enviando || !online || n < 1 || n > LIMITE_TEXTO || texto.trim() === ""}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{editando ? <path d="M5 13l4 4L19 7" /> : <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" />}</svg>
              </button>
            </form>
            <p id="contador-mensagem" className={s.contador} data-alerta={n > LIMITE_TEXTO - 50 || undefined}>{n}/{LIMITE_TEXTO}</p>
          </>
        ) : (
          <p className={s.aviso} role="status">
            {indisponivel ? "Esta conta não está disponível agora." : "Só quem se segue mutuamente troca mensagens. O histórico continua aqui, mas não dá para enviar novas."}
          </p>
        )}
      </div>

      {denunciando ? (
        <DialogoDenuncia tipo="mensagem" alvo={String(denunciando.id)} aoFechar={() => setDenunciando(null)} enviarCom={(motivo, detalhe) => denunciarMensagemAcao(denunciando.id, motivo, detalhe)} />
      ) : null}

      <Dialog
        aberto={confirmar !== null}
        onFechar={() => setConfirmar(null)}
        titulo={confirmar === "bloquear" ? `Bloquear ${nome}?` : "Apagar conversa para você?"}
        acoes={
          <>
            <Button variant="secondary" onClick={() => setConfirmar(null)} disabled={agindo}>Cancelar</Button>
            <Button variant="danger" onClick={() => void confirmarAcao()} loading={agindo}>{confirmar === "bloquear" ? "Bloquear" : "Apagar"}</Button>
          </>
        }
      >
        <p>
          {confirmar === "bloquear"
            ? "Vocês deixam de se seguir, não trocam mais mensagens nem se marcam, e os Instants entre vocês somem. A pessoa não é avisada. Você pode desbloquear em Preferências."
            : "O histórico some só para você. A outra pessoa continua vendo. Mensagens novas fazem a conversa voltar."}
        </p>
      </Dialog>
      {carregandoAntes ? <Spinner label="Carregando mensagens" /> : null}
    </div>
  );
}

async function denunciarMensagemAcao(id: number, motivo: string, detalhe: string) {
  const r = await denunciarMensagem(id, motivo, detalhe);
  return r.ok ? ({ ok: true } as const) : ({ ok: false, motivo: r.motivo === "limite" ? "limite" : r.motivo === "indisponivel" ? "inexistente" : r.motivo === "invalido" ? "invalido" : "indisponivel" } as const);
}
