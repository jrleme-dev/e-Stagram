"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Input, Select } from "@/components/ui";
import { criarRascunho, type Motivo } from "./acoes";
import { hojeEmBrasilia, somarDias, type TipoEdicao } from "./tipos";
import s from "./agenda.module.css";

const MENSAGEM: Partial<Record<Motivo, string>> = {
  sem_permissao: "Você não tem permissão de editor da Agenda.",
  data_invalida: "A data precisa estar entre os últimos 30 dias e amanhã.",
  limite: "Limite de rascunhos ou de edições do dia atingido. Publique ou exclua algum antes.",
  invalido: "Confira o tipo, a data e o título.",
};

export function NovaEdicao() {
  const router = useRouter();
  const hoje = hojeEmBrasilia();
  const [tipo, setTipo] = useState<TipoEdicao>("diaria");
  const [data, setData] = useState(hoje);
  const [titulo, setTitulo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function criar(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setErro(null);
    const r = await criarRascunho({ tipo, data, titulo }).catch(() => null);
    if (r?.ok) {
      router.push(`/agenda/editor/${r.id}`);
      return;
    }
    setEnviando(false);
    setErro(r ? (MENSAGEM[r.motivo] ?? "Não foi possível criar o rascunho agora.") : "Não foi possível criar o rascunho agora.");
  }

  return (
    <form className={s.painel} onSubmit={(e) => void criar(e)} aria-labelledby="nova-titulo">
      <h2 id="nova-titulo">Nova edição</h2>
      <div className={s.campos}>
        <Select label="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value as TipoEdicao)}>
          <option value="diaria">Agenda Diária</option>
          <option value="especial">Agenda Especial</option>
        </Select>
        <Input label="Data da edição" type="date" value={data} min={somarDias(hoje, -29)} max={somarDias(hoje, 1)} onChange={(e) => setData(e.target.value)} required />
        {tipo === "especial" ? (
          <Input label="Título" value={titulo} maxLength={160} onChange={(e) => setTitulo(e.target.value)} required hint="Ex.: PL 8085/2026. O título da Especial é digitado por você." />
        ) : null}
        <p className={s.mudo}>A leitura automática do PDF ainda não está disponível: o conteúdo é preenchido na conferência. Nada vai ao ar antes de você publicar.</p>
        <p role="alert" className={erro ? s.erro : "sr-only"}>{erro ?? ""}</p>
        <div><Button type="submit" loading={enviando}>Criar rascunho</Button></div>
      </div>
    </form>
  );
}
