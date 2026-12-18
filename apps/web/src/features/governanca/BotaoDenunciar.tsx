"use client";

import { useId, useState } from "react";
import { Button, Dialog } from "@/components/ui";
import { denunciar, type ResultadoDenuncia } from "./acoes";
import { LIMITE_DETALHE, MOTIVOS_DENUNCIA, type MotivoDenuncia, type TipoAlvo } from "./tipos";
import s from "./governanca.module.css";

const MENSAGENS: Record<Exclude<ResultadoDenuncia, { ok: true }>["motivo"], string> = {
  limite: "Muitas denúncias em pouco tempo. Aguarde um pouco e tente de novo.",
  propria: "Você não pode denunciar o próprio conteúdo.",
  inexistente: "Esse conteúdo não está mais disponível.",
  invalido: "Confira o motivo e o texto (até 300 caracteres, sem caracteres de controle).",
  indisponivel: "Não foi possível enviar agora. Tente de novo.",
};
const ROTULO_ALVO: Record<TipoAlvo | "mensagem", string> = { post: "este post", comentario: "este comentário", perfil: "este perfil", instant: "este Instant", mensagem: "esta mensagem" };

// Conta por pontos de código Unicode, igual ao banco.
const contar = (t: string) => Array.from(t).length;

type Props = { tipo: TipoAlvo; alvo: string; nome?: string };

// Qualquer membro ativo pode denunciar o que não é seu. O limite e a permissão são do banco; aqui só a interface.
export function BotaoDenunciar({ tipo, alvo, nome }: Props) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <Button variant="ghost" onClick={() => setAberto(true)} aria-label={`Denunciar ${nome ? `o perfil de ${nome}` : ROTULO_ALVO[tipo]}`}>Denunciar</Button>
      {/* Montado só quando aberto: cada abertura começa com o formulário limpo. */}
      {aberto ? <DialogoDenuncia tipo={tipo} alvo={alvo} aoFechar={() => setAberto(false)} /> : null}
    </>
  );
}

/** Diálogo de denúncia; quem usa monta o componente só enquanto estiver aberto. */
export function DialogoDenuncia({ tipo, alvo, aoFechar, enviarCom }: {
  tipo: TipoAlvo | "mensagem";
  alvo: string;
  aoFechar: () => void;
  /** Envio próprio (mensagens têm função própria no banco). Sem ele, usa a denúncia comum. */
  enviarCom?: (motivo: MotivoDenuncia, detalhe: string) => Promise<ResultadoDenuncia>;
}) {
  const grupo = useId();
  const campo = useId();
  const [motivo, setMotivo] = useState<MotivoDenuncia | null>(null);
  const [detalhe, setDetalhe] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [enviada, setEnviada] = useState(false);
  const n = contar(detalhe);

  async function enviar() {
    if (!motivo || enviando) return;
    setEnviando(true);
    setErro(null);
    const r = await (enviarCom ? enviarCom(motivo, detalhe) : denunciar(tipo, alvo, motivo, detalhe)).catch(() => ({ ok: false as const, motivo: "indisponivel" as const }));
    if (r.ok) setEnviada(true);
    else setErro(MENSAGENS[r.motivo]);
    setEnviando(false);
  }

  return (
    <>
      <Dialog
        aberto
        onFechar={aoFechar}
        titulo={enviada ? "Denúncia enviada" : `Denunciar ${ROTULO_ALVO[tipo]}`}
        acoes={
          enviada ? (
            <Button onClick={aoFechar}>Fechar</Button>
          ) : (
            <>
              <Button variant="secondary" onClick={aoFechar} disabled={enviando}>Cancelar</Button>
              <Button variant="danger" onClick={() => void enviar()} loading={enviando} disabled={!motivo || n > LIMITE_DETALHE}>Enviar denúncia</Button>
            </>
          )
        }
      >
        {enviada ? (
          <p role="status">Obrigado. A administração vai analisar. Você não será identificado para a outra pessoa.</p>
        ) : (
          <>
            <fieldset className={s.fieldset}>
              <legend className={s.legenda}>Qual é o problema?</legend>
              {MOTIVOS_DENUNCIA.map((m) => (
                <label key={m.valor} className={s.opcao}>
                  <input type="radio" name={grupo} value={m.valor} checked={motivo === m.valor} onChange={() => setMotivo(m.valor)} />
                  <span>{m.rotulo}</span>
                </label>
              ))}
            </fieldset>
            <label htmlFor={campo} className={s.legenda}>Quer acrescentar algo? (opcional)</label>
            <textarea
              id={campo}
              className={s.texto}
              rows={3}
              value={detalhe}
              onChange={(e) => setDetalhe(e.target.value)}
              aria-describedby={`${campo}-contador`}
              aria-invalid={n > LIMITE_DETALHE || undefined}
            />
            <p id={`${campo}-contador`} className={s.contador} data-alerta={n >= LIMITE_DETALHE - 30 || undefined}>
              {n}/{LIMITE_DETALHE}{n > LIMITE_DETALHE ? " · acima do limite" : ""}
            </p>
            <p className={s.dica}>Só a administração vê esta denúncia. Denúncias falsas repetidas podem levar à suspensão.</p>
            {erro ? <p className={s.erro} role="alert">{erro}</p> : null}
          </>
        )}
      </Dialog>
    </>
  );
}
