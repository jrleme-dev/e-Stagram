"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, Input, Select } from "@/components/ui";
import type { FestivoExtra } from "@/lib/festivos";
import { criarDataExtra, desligarDataPadrao, removerDataExtra, type ResultadoTema } from "./admin-acoes";
import { definirPrevia } from "./preferencia";
import s from "@/features/organizadores/organizadores.module.css";

export type LinhaPadrao = { id: string; nome: string; emoji: string; inicio: string; fim: string; ano: number; desligada: boolean };
export type Paleta = { id: string; nome: string };

const fmt = (iso: string) => iso.split("-").reverse().join("/");

/** "Ver agora": aplica a paleta só neste navegador, sem gravar nada; sai ao clicar de novo ou ao deixar a página. */
function usePrevia() {
  const [ativa, setAtiva] = useState<string | null>(null);
  useEffect(() => {
    definirPrevia(ativa);
    return () => definirPrevia(null);
  }, [ativa]);
  return [ativa, setAtiva] as const;
}

export function GerirTemas({ hoje, noAr, padrao, extras, paletas }: { hoje: string; noAr: string | null; padrao: LinhaPadrao[]; extras: FestivoExtra[]; paletas: Paleta[] }) {
  const router = useRouter();
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const [previa, setPrevia] = usePrevia();
  const [f, setF] = useState({ nome: "", saudacao: "", paleta: paletas[0]?.id ?? "natal", inicio: hoje, fim: hoje });

  async function executar(chamar: () => Promise<ResultadoTema>, sucesso: string, aoOk?: () => void) {
    setOcupado(true);
    setMsg(null);
    const r = await chamar().catch((): ResultadoTema => ({ ok: false, erro: "Não foi possível salvar agora. Tente de novo." }));
    setOcupado(false);
    setMsg(r.ok ? { ok: true, texto: sucesso } : { ok: false, texto: r.erro ?? "Não foi possível salvar." });
    if (r.ok) { aoOk?.(); router.refresh(); }
  }

  const botaoPrevia = (paleta: string) => (
    <Button type="button" variant="secondary" onClick={() => setPrevia(previa === paleta ? null : paleta)}>
      {previa === paleta ? "Sair da prévia" : "Ver agora"}
    </Button>
  );

  return (
    <div className={s.pagina}>
      <section className={s.painel} aria-labelledby="t-padrao">
        <h2 id="t-padrao">Datas padrão</h2>
        <p className={s.vazio} role="status"><strong>No ar agora para todos: {noAr ?? "nenhum tema (visual padrão)"}.</strong></p>
        <p className={s.vazio}>Cada data só aparece no período indicado; “Religar” apenas devolve a data ao calendário, não a coloca no ar fora do período. Para usar um tema hoje, clique em “Aplicar hoje”. Desligar vale só para o período indicado (este ano) e some o tema e a saudação para todos.</p>
        <ul className={s.lista}>
          {padrao.map((p) => (
            <li key={p.id} className={s.pessoa}>
              <span><strong>{p.emoji} {p.nome}</strong><small>{fmt(p.inicio)} a {fmt(p.fim)}{p.desligada ? " · desligada" : ""}</small></span>
              <span className={s.permissoes}>
                {botaoPrevia(p.id)}
                <Button type="button" variant="secondary" disabled={ocupado}
                  onClick={() => void executar(() => criarDataExtra({ nome: `${p.nome} (hoje)`, saudacao: "", paleta: p.id, inicio: hoje, fim: hoje }), `${p.nome} aplicado hoje para todos. Termina ao fim do dia.`)}>
                  Aplicar hoje
                </Button>
                <Button type="button" variant="secondary" disabled={ocupado}
                  onClick={() => void executar(() => desligarDataPadrao(p.id, p.ano, !p.desligada), p.desligada ? "Data religada." : "Data desligada neste ano.")}>
                  {p.desligada ? "Religar" : "Desligar"}
                </Button>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <form className={s.painel} onSubmit={(e) => {
        e.preventDefault();
        void executar(() => criarDataExtra(f), "Data extra criada.", () => setF((a) => ({ ...a, nome: "", saudacao: "" })));
      }}>
        <h2>Nova data extra</h2>
        <div className={s.campos}>
          <Input label="Nome (até 40)" value={f.nome} maxLength={40} required onChange={(e) => setF({ ...f, nome: e.target.value })} />
          <Input label="Saudação da faixa (opcional, até 60; vazia = só as cores)" value={f.saudacao} maxLength={60} onChange={(e) => setF({ ...f, saudacao: e.target.value })} />
          <Select label="Paleta" value={f.paleta} onChange={(e) => setF({ ...f, paleta: e.target.value })}>
            {paletas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </Select>
          <Input label="Início" type="date" min={hoje} value={f.inicio} required onChange={(e) => setF({ ...f, inicio: e.target.value, fim: e.target.value > f.fim ? e.target.value : f.fim })} />
          <Input label="Fim (até 14 dias)" type="date" min={f.inicio} value={f.fim} required onChange={(e) => setF({ ...f, fim: e.target.value })} />
          <div className={s.permissoes}>
            <Button type="submit" loading={ocupado}>Criar data extra</Button>
            {botaoPrevia(f.paleta)}
          </div>
        </div>
      </form>

      <section className={s.painel} aria-labelledby="t-extras">
        <h2 id="t-extras">Datas extras</h2>
        {extras.length === 0 ? <p className={s.vazio}>Nenhuma data extra vigente ou futura.</p> : (
          <ul className={s.lista}>
            {extras.map((e) => (
              <li key={e.id} className={s.pessoa}>
                <span><strong>{e.nome}</strong><small>{fmt(e.inicio)} a {fmt(e.fim)} · {paletas.find((p) => p.id === e.paleta)?.nome ?? e.paleta}{e.saudacao ? ` · “${e.saudacao}”` : " · sem faixa"}</small></span>
                <span className={s.permissoes}>
                  {botaoPrevia(e.paleta)}
                  <Button type="button" variant="danger" disabled={ocupado} onClick={() => void executar(() => removerDataExtra(e.id), "Data extra removida.")}>Remover</Button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      {msg ? <p className={msg.ok ? s.ok : s.erro} role={msg.ok ? "status" : "alert"}>{msg.texto}</p> : null}
    </div>
  );
}
