"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Avatar, Button, Dialog, IconPlus } from "@/components/ui";
import { useOnline } from "@/lib/conectividade";
import { iniciarConversa, listarContatosMutuos, type ContatoView } from "./acoes";
import { FRASE_ERRO } from "./tipos";
import s from "./mensagens.module.css";

// Lista só quem se segue mutuamente (a regra e o teto são do banco). A busca consulta o servidor com atraso curto
// e não guarda o que foi digitado.
export function NovaConversa() {
  const roteador = useRouter();
  const online = useOnline();
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState("");
  const [itens, setItens] = useState<ContatoView[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [abrindo, setAbrindo] = useState<string | null>(null);
  const [, iniciar] = useTransition();
  const ultima = useRef(0);

  useEffect(() => {
    if (!aberto) return;
    const minha = ++ultima.current;
    const t = setTimeout(async () => {
      const r = await listarContatosMutuos(busca).catch(() => null);
      if (minha !== ultima.current) return;
      if (r?.ok) { setItens(r.itens); setErro(null); }
      else { setItens([]); setErro(r ? FRASE_ERRO[r.motivo] : FRASE_ERRO.rede); }
    }, busca ? 250 : 0);
    return () => clearTimeout(t);
  }, [aberto, busca]);

  function fechar() {
    setAberto(false);
    setBusca("");
    setItens(null);
    setErro(null);
    setAbrindo(null);
  }

  function escolher(c: ContatoView) {
    if (abrindo) return;
    setAbrindo(c.id);
    setErro(null);
    iniciar(async () => {
      const r = await iniciarConversa(c.id).catch(() => null);
      if (r?.ok) { fechar(); roteador.push(`/mensagens/${r.id}`); }
      else { setAbrindo(null); setErro(r ? FRASE_ERRO[r.motivo] : FRASE_ERRO.rede); }
    });
  }

  return (
    <>
      <Button onClick={() => setAberto(true)} disabled={!online} aria-label="Nova conversa">
        <IconPlus aria-hidden="true" /> <span className={s.novaTexto}>Nova conversa</span>
      </Button>
      <Dialog aberto={aberto} onFechar={fechar} titulo="Nova conversa">
        <p className={s.mini}>Pessoas que você segue e que também seguem você.</p>
        <div className={s.pesquisa}>
          <label htmlFor="busca-contatos" className="sr-only">Buscar pessoa</label>
          <input id="busca-contatos" type="search" value={busca} onChange={(e) => setBusca(e.target.value.slice(0, 80))} placeholder="Buscar por nome ou @usuário" autoComplete="off" />
        </div>
        {erro ? <p className={s.erro} role="alert">{erro}</p> : null}
        {itens === null ? <p className={s.semResultado} role="status">Carregando…</p> : null}
        {itens !== null && itens.length === 0 && !erro ? (
          <p className={s.semResultado} role="status">{busca ? "Nenhuma pessoa encontrada." : "Você ainda não tem contatos que se seguem mutuamente. Siga alguém e peça para seguir você de volta."}</p>
        ) : null}
        <ul className={s.contatos}>
          {(itens ?? []).map((c) => (
            <li key={c.id}>
              <button type="button" className={s.contato} onClick={() => escolher(c)} disabled={abrindo !== null} aria-busy={abrindo === c.id || undefined}>
                <Avatar nome={c.nome} size={42} usuario={c.usuario} perfilId={c.id} />
                <span className={s.texto}>
                  <span className={s.nome}>{c.nome}</span>
                  <span className={s.mini}>@{c.usuario}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Dialog>
    </>
  );
}
