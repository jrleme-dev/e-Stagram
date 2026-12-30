"use client";

import { useState } from "react";
import { Button, Dialog, IconBell, IconCheck, useToast } from "@/components/ui";
import { cx } from "@/components/ui/cx";
import { definirLembrete } from "./acoes";
import { podeLembrar } from "./faixa";
import { opcaoDisponivel, rotuloInstante, type Lembrete } from "./tipos";
import s from "./eventos.module.css";

type Props = {
  eventoId: string;
  titulo: string;
  diaInteiro: boolean;
  instanteVespera: string;
  instanteNoDia: string;
  inicial: Lembrete | null;
  /** Evento cancelado ou encerrado: não dá mais para ligar lembretes. */
  bloqueado?: "cancelado" | "encerrado" | null;
  pequeno?: boolean;
  larga?: boolean;
  /** Botão desligado em contorno, sem o preenchimento de ação principal (faixa do topo do feed). */
  discreto?: boolean;
  /** Sem lembrete salvo e com os dois horários vencidos, não mostra o botão. */
  ocultarSemOpcao?: boolean;
  /** Instante usado pelo servidor ao renderizar; o navegador parte do mesmo valor (sem divergência na hidratação). */
  referencia?: string;
};

/** Botão "Lembrar-me" e a folha com as duas opções. Quem decide o horário e o limite é o banco; aqui só se mostra. */
export function LembrarMe({ eventoId, titulo, diaInteiro, instanteVespera, instanteNoDia, inicial, bloqueado = null, pequeno = false, larga = false, discreto = false, ocultarSemOpcao = false, referencia }: Props) {
  const { avisar } = useToast();
  const [aberto, setAberto] = useState(false);
  const [atual, setAtual] = useState<Lembrete>(inicial ?? { vespera: false, noDia: false });
  const [vespera, setVespera] = useState(atual.vespera);
  const [noDia, setNoDia] = useState(atual.noDia);
  const [agora, setAgora] = useState(() => (referencia ? new Date(referencia) : new Date()));
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  // O mesmo evento pode aparecer na faixa do topo e no post: quando o servidor devolve um lembrete novo, todos acompanham.
  const chaveInicial = `${inicial?.vespera === true}|${inicial?.noDia === true}`;
  const [chaveVista, setChaveVista] = useState(chaveInicial);
  if (chaveVista !== chaveInicial) {
    setChaveVista(chaveInicial);
    setAtual(inicial ?? { vespera: false, noDia: false });
  }

  const ligado = atual.vespera || atual.noDia;
  const vesperaOk = opcaoDisponivel(instanteVespera, agora);
  const noDiaOk = opcaoDisponivel(instanteNoDia, agora);

  function abrir() {
    setAgora(new Date());
    setVespera(atual.vespera);
    setNoDia(atual.noDia);
    setErro(null);
    setAberto(true);
  }

  async function salvar() {
    setOcupado(true);
    setErro(null);
    const r = await definirLembrete(eventoId, vespera, noDia).catch(() => null);
    setOcupado(false);
    if (!r) return setErro("Não foi possível agora. Tente de novo em instantes.");
    if (!r.ok) return setErro(r.mensagem);
    setAtual({ vespera: r.vespera, noDia: r.noDia });
    setAberto(false);
    avisar(r.vespera || r.noDia ? "Lembrete salvo." : "Lembrete removido.");
  }

  if (bloqueado) return null;
  if (ocultarSemOpcao && !aberto && !podeLembrar(atual, instanteVespera, instanteNoDia, agora)) return null;
  const mudou = vespera !== atual.vespera || noDia !== atual.noDia;
  const removendo = !vespera && !noDia && ligado;

  return (
    <>
      <button
        type="button"
        className={cx(s.botao, ligado ? s.ativo : discreto ? s.discreto : s.primario, pequeno && s.mini)}
        style={larga ? { width: "100%" } : undefined}
        onClick={abrir}
        aria-haspopup="dialog"
        aria-label={ligado ? `Lembrete ativo para ${titulo}. Alterar` : `Lembrar-me de ${titulo}`}
      >
        {ligado ? <IconCheck size={20} /> : <IconBell size={20} />}
        {ligado ? "Lembrete ativo" : "Lembrar-me"}
      </button>
      <Dialog
        aberto={aberto}
        onFechar={() => setAberto(false)}
        titulo="Lembrar-me"
        variante="sheet"
        acoes={
          <>
            <Button variant="ghost" onClick={() => setAberto(false)}>Cancelar</Button>
            <Button onClick={() => void salvar()} loading={ocupado} disabled={!mudou}>{removendo ? "Remover lembrete" : "Salvar"}</Button>
          </>
        }
      >
        <p className={s.texto} style={{ marginBottom: 12 }}>
          Avisamos no sino e no celular (se as notificações estiverem ligadas). Ninguém vê quem marcou lembrete.
        </p>
        <fieldset className={s.opcoes}>
          <legend className="sr-only">Quando avisar</legend>
          <label className={s.opcao}>
            <input type="checkbox" checked={vespera} disabled={!vesperaOk && !atual.vespera} onChange={(e) => setVespera(e.target.checked)} />
            <span className={s.opcaoTexto}>
              <strong>Na véspera (17h)</strong>
              <small>{rotuloInstante(instanteVespera)}</small>
              {!vesperaOk ? <em>Este horário já passou.</em> : null}
            </span>
          </label>
          <label className={s.opcao}>
            <input type="checkbox" checked={noDia} disabled={!noDiaOk && !atual.noDia} onChange={(e) => setNoDia(e.target.checked)} />
            <span className={s.opcaoTexto}>
              <strong>{diaInteiro ? "No dia (8h)" : "No dia (1 hora antes)"}</strong>
              <small>{rotuloInstante(instanteNoDia)}</small>
              {!noDiaOk ? <em>Este horário já passou.</em> : null}
            </span>
          </label>
        </fieldset>
        {erro ? <p className={s.erro} role="alert">{erro}</p> : null}
      </Dialog>
    </>
  );
}
