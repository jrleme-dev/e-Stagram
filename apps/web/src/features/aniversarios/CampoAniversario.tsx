"use client";

import { useState, useTransition } from "react";
import { Button, Dialog, IconCheck, IconLock, Select } from "@/components/ui";
import { removerAniversario, salvarAniversario } from "./acoes";
import { diasDoMes, MESES, rotuloData, type DataAniversario } from "./tipos";
import s from "./aniversarios.module.css";

type Props = {
  /** Data já salva (ou null). */
  inicial: DataAniversario | null;
  /** Chamado depois de salvar ou apagar com sucesso. */
  aoMudar?: (data: DataAniversario | null) => void;
  /** Mostra o texto de privacidade (só a pessoa e quem se segue mutuamente veem). */
  explicar?: boolean;
};

/** Dia e mês do aniversário (sem ano). Quem decide limite, validade e quem vê é o banco; aqui só se escolhe e se mostra o resultado. */
export function CampoAniversario({ inicial, aoMudar, explicar = true }: Props) {
  const [mes, setMes] = useState(inicial ? String(inicial.mes) : "");
  const [dia, setDia] = useState(inicial ? String(inicial.dia) : "");
  const [salva, setSalva] = useState<DataAniversario | null>(inicial);
  const [msg, setMsg] = useState<{ tipo: "erro" | "ok"; texto: string } | null>(null);
  const [confirmaApagar, setConfirmaApagar] = useState(false);
  const [pendente, iniciar] = useTransition();

  const maxDia = mes ? diasDoMes(Number(mes)) : 31;
  const mudou = salva === null ? Boolean(mes && dia) : String(salva.mes) !== mes || String(salva.dia) !== dia;

  function trocarMes(v: string) {
    setMes(v);
    // Ao trocar para um mês menor, um dia que não existe mais é limpo (não é corrigido às escondidas).
    if (v && dia && Number(dia) > diasDoMes(Number(v))) {
      setDia("");
      setMsg({ tipo: "erro", texto: "Escolha um dia válido para o mês selecionado." });
      return;
    }
    setMsg(null);
  }

  function salvar() {
    setMsg(null);
    iniciar(async () => {
      const r = await salvarAniversario(mes, dia);
      if (!r.ok) return setMsg({ tipo: "erro", texto: r.erro });
      setSalva(r.data);
      setMsg({ tipo: "ok", texto: r.data ? `Salvo: ${rotuloData(r.data)}.` : "Salvo." });
      aoMudar?.(r.data);
    });
  }

  function apagar() {
    setMsg(null);
    iniciar(async () => {
      const r = await removerAniversario();
      setConfirmaApagar(false);
      if (!r.ok) return setMsg({ tipo: "erro", texto: r.erro });
      setSalva(null);
      setMes("");
      setDia("");
      setMsg({ tipo: "ok", texto: "Data apagada." });
      aoMudar?.(null);
    });
  }

  return (
    <div className={s.campo}>
      {explicar ? (
        <p className={s.nota}><IconLock size={20} />Só dia e mês, sem o ano. Só você e seus seguidores mútuos veem a data. É opcional.</p>
      ) : null}
      <div className={s.linha}>
        <Select label="Dia" value={dia} onChange={(e) => { setDia(e.target.value); setMsg(null); }}>
          <option value="">Dia</option>
          {Array.from({ length: maxDia }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d}</option>)}
        </Select>
        <Select label="Mês" value={mes} onChange={(e) => trocarMes(e.target.value)}>
          <option value="">Mês</option>
          {MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
        </Select>
      </div>
      {msg ? (
        <p className={msg.tipo === "erro" ? s.erro : s.ok} role={msg.tipo === "erro" ? "alert" : "status"}>{msg.texto}</p>
      ) : (
        <p className={s.dica} role="status">Até 3 alterações em 30 dias. Apagar não conta.</p>
      )}
      <div className={s.acoes}>
        <Button type="button" onClick={salvar} loading={pendente} disabled={!mes || !dia || !mudou}><IconCheck size={20} /> Salvar data</Button>
        {salva ? <Button type="button" variant="danger" onClick={() => setConfirmaApagar(true)} disabled={pendente}>Apagar data</Button> : null}
      </div>
      <Dialog aberto={confirmaApagar} onFechar={() => setConfirmaApagar(false)} titulo="Apagar data?">
        <div className={s.confirma}>
          <p>Sua data será apagada e você sairá da lista de aniversariantes. Se o cartão deste ano já foi criado, ele ficará oculto e não voltará se você cadastrar a data de novo.</p>
          <div className={s.confirmaAcoes}>
            <Button variant="secondary" onClick={() => setConfirmaApagar(false)} disabled={pendente}>Cancelar</Button>
            <Button variant="danger" onClick={apagar} loading={pendente}>Apagar data</Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
