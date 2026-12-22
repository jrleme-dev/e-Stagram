"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui";
import s from "@/features/perfil/config.module.css";
import { obterChavePublica, obterEstadoPush, registrarAssinatura, removerAssinatura, salvarPreferenciasPush } from "./acoes";
import { assinaturaAtual, pushSuportado } from "./cliente";
import { base64urlParaBytes, bytesParaBase64url, type PreferenciasPush } from "./validacao";

type Situacao = "carregando" | "sem-suporte" | "ios-sem-instalar" | "bloqueado" | "desligado" | "ligado";
const PADRAO: PreferenciasPush = { seguidor: true, curtida: true, comentario: true, instant: true, mencao: true, mensagem: true, evento: true };
const ROTULOS: Array<[keyof PreferenciasPush, string]> = [
  ["seguidor", "Novo seguidor"],
  ["curtida", "Curtidas nos seus posts"],
  ["comentario", "Comentários nos seus posts"],
  ["instant", "Instants e reações aos seus Instants"],
  ["mencao", "Menções (quando marcarem você em um post)"],
  ["mensagem", "Conversas (aviso sem o texto da mensagem)"],
  ["evento", "Lembretes de eventos"],
];
const MSG = {
  preparando: "O envio de notificações está sendo preparado. Tente de novo em alguns segundos.",
  limite: "Muitas tentativas em pouco tempo. Tente de novo mais tarde.",
  invalido: "Este navegador não é compatível com as notificações do e-Stagram.",
  indisponivel: "Não foi possível agora. Tente de novo.",
} as const;

const ehIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const instalado = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

// Notificações no aparelho (push): desligadas por padrão; quem liga escolhe o que quer receber. O texto nunca traz conteúdo
// de post, comentário ou foto, só quem fez o quê.
export function PushConfig() {
  const [situacao, setSituacao] = useState<Situacao>("carregando");
  const [prefs, setPrefs] = useState<PreferenciasPush>(PADRAO);
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState<{ tipo: "erro" | "ok"; texto: string } | null>(null);

  useEffect(() => {
    let vivo = true;
    (async () => {
      const suporte = pushSuportado();
      const sub = suporte ? await assinaturaAtual().catch(() => null) : null;
      const estado = suporte ? await obterEstadoPush(sub?.endpoint).catch(() => null) : null;
      if (!vivo) return;
      if (!suporte) return setSituacao(ehIos() && !instalado() ? "ios-sem-instalar" : "sem-suporte");
      if (estado?.ok) setPrefs({ seguidor: estado.estado.seguidor, curtida: estado.estado.curtida, comentario: estado.estado.comentario, instant: estado.estado.instant, mencao: estado.estado.mencao, mensagem: estado.estado.mensagem, evento: estado.estado.evento });
      if (Notification.permission === "denied") return setSituacao("bloqueado");
      setSituacao(sub && estado?.ok && estado.estado.nesteAparelho ? "ligado" : "desligado");
    })();
    return () => {
      vivo = false;
    };
  }, []);

  async function ligar() {
    setOcupado(true);
    setMsg(null);
    try {
      // O pedido de permissão precisa vir de um clique (este botão).
      const permissao = await Notification.requestPermission();
      if (permissao !== "granted") {
        setSituacao(permissao === "denied" ? "bloqueado" : "desligado");
        return;
      }
      const chave = await obterChavePublica();
      if (!chave.ok) return setMsg({ tipo: "erro", texto: MSG[chave.motivo] });
      const reg = await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64urlParaBytes(chave.chave) }));
      const r = await registrarAssinatura({ endpoint: sub.endpoint, p256dh: bytesParaBase64url(sub.getKey("p256dh")), auth: bytesParaBase64url(sub.getKey("auth")) });
      if (!r.ok) {
        await sub.unsubscribe().catch(() => undefined);
        return setMsg({ tipo: "erro", texto: MSG[r.motivo] });
      }
      setSituacao("ligado");
      setMsg({ tipo: "ok", texto: "Notificações ligadas neste aparelho." });
    } catch {
      setMsg({ tipo: "erro", texto: MSG.indisponivel });
    } finally {
      setOcupado(false);
    }
  }

  async function desligar() {
    setOcupado(true);
    setMsg(null);
    try {
      const sub = await assinaturaAtual();
      if (sub) {
        await removerAssinatura(sub.endpoint);
        await sub.unsubscribe();
      }
      setSituacao("desligado");
      setMsg({ tipo: "ok", texto: "Notificações desligadas neste aparelho." });
    } catch {
      setMsg({ tipo: "erro", texto: MSG.indisponivel });
    } finally {
      setOcupado(false);
    }
  }

  async function alternar(chave: keyof PreferenciasPush, valor: boolean) {
    const anterior = prefs;
    const novo = { ...prefs, [chave]: valor };
    setPrefs(novo);
    const r = await salvarPreferenciasPush(novo).catch(() => ({ ok: false as const, motivo: "indisponivel" as const }));
    if (!r.ok) {
      setPrefs(anterior);
      setMsg({ tipo: "erro", texto: MSG[r.motivo] });
    }
  }

  if (situacao === "carregando") return <p className={s.dica} role="status">Verificando este aparelho…</p>;
  if (situacao === "sem-suporte") return <p className={s.dica}>Este navegador não oferece notificações push. Você continua recebendo tudo dentro do app.</p>;
  if (situacao === "ios-sem-instalar") {
    return <p className={s.dica}>No iPhone e no iPad, as notificações só funcionam com o app instalado na tela de início (Compartilhar, depois Adicionar à Tela de Início). Instale e volte aqui.</p>;
  }
  if (situacao === "bloqueado") {
    return <p className={s.dica}>As notificações estão bloqueadas para este site no navegador. Libere nas configurações do site e recarregue a página.</p>;
  }

  return (
    <div className={s.form}>
      <p role="status">
        Neste aparelho: <strong>{situacao === "ligado" ? "ligadas" : "desligadas"}</strong>
      </p>
      <p className={s.dica}>A notificação mostra só quem fez o quê (por exemplo, “Ana curtiu o seu post”), nunca o conteúdo.</p>
      {situacao === "ligado" ? (
        <>
          <fieldset className={s.grupo}>
            <legend>Quero receber</legend>
            {ROTULOS.map(([chave, rotulo]) => (
              <label key={chave} className={s.opcao}>
                <input type="checkbox" checked={prefs[chave]} onChange={(e) => void alternar(chave, e.target.checked)} />
                {rotulo}
              </label>
            ))}
          </fieldset>
          <div><Button variant="secondary" onClick={() => void desligar()} loading={ocupado}>Desligar notificações</Button></div>
        </>
      ) : (
        <div><Button onClick={() => void ligar()} loading={ocupado}>Ligar notificações neste aparelho</Button></div>
      )}
      {msg ? <p className={msg.tipo === "erro" ? s.erro : s.ok} role={msg.tipo === "erro" ? "alert" : "status"}>{msg.texto}</p> : null}
    </div>
  );
}
