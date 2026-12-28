"use client";

import { useState, useTransition } from "react";
import { Button, Select } from "@/components/ui";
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
  const [pendente, iniciar] = useTransition();

  const maxDia = mes ? diasDoMes(Number(mes)) : 31;
  const mudou = salva === null ? Boolean(mes && dia) : String(salva.mes) !== mes || String(salva.dia) !== dia;

  function trocarMes(v: string) {
    setMes(v);
    // Ao trocar para um mês menor, um dia que não existe mais é limpo (não é corrigido às escondidas).
    if (v && dia && Number(dia) > diasDoMes(Number(v))) setDia("");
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
      {explicar ? (
        <p className={s.dica}>
          Só dia e mês, sem o ano. Só você e quem você segue e também segue você veem esta data. É opcional e você pode mudar ou apagar quando quiser (até 3 mudanças a cada 30 dias).
        </p>
      ) : null}
      {msg ? <p className={msg.tipo === "erro" ? s.erro : s.ok} role={msg.tipo === "erro" ? "alert" : "status"}>{msg.texto}</p> : null}
      <div className={s.acoes}>
        <Button type="button" onClick={salvar} loading={pendente} disabled={!mes || !dia || !mudou}>Salvar data</Button>
        {salva ? <Button type="button" variant="secondary" onClick={apagar} disabled={pendente}>Apagar data</Button> : null}
      </div>
    </div>
  );
}
