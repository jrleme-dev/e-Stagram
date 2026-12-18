"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Avatar, Button, EmptyState, ErrorState, Spinner } from "@/components/ui";
import { BotaoSeguir } from "@/features/perfil/BotaoSeguir";
import { carregarMaisPessoas, carregarMaisSeguidores } from "./acoes";
import type { PessoaView, TipoLista } from "./tipos";
import s from "./pessoas.module.css";

type Origem = { tipo: "busca"; q: string } | { tipo: TipoLista; perfilId: string };
type Props = { iniciais: PessoaView[]; proximo: string | null; origem: Origem; vazio: { titulo: string; texto?: string } };

export function ListaPessoas({ iniciais, proximo, origem, vazio }: Props) {
  const [lista, setLista] = useState(iniciais);
  const [cursor, setCursor] = useState(proximo);
  const [carregando, setCarregando] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const ocupado = useRef(false);

  async function mais() {
    if (!cursor || ocupado.current) return;
    ocupado.current = true;
    setCarregando(true);
    setFalhou(false);
    const r = await (origem.tipo === "busca" ? carregarMaisPessoas(origem.q, cursor) : carregarMaisSeguidores(origem.perfilId, origem.tipo, cursor)).catch(() => ({ erro: true as const }));
    if ("erro" in r) setFalhou(true);
    else {
      setLista((atual) => {
        const ja = new Set(atual.map((p) => p.id));
        return [...atual, ...r.pessoas.filter((p) => !ja.has(p.id))];
      });
      setCursor(r.proximo);
    }
    setCarregando(false);
    ocupado.current = false;
  }

  if (lista.length === 0) return <EmptyState titulo={vazio.titulo} texto={vazio.texto} />;
  return (
    <div className={s.wrap}>
      <ul className={s.lista}>
        {lista.map((p) => (
          <li key={p.id} className={s.item}>
            <Avatar nome={p.nome} size={56} usuario={p.usuario} perfilId={p.id} />
            <div className={s.quem}>
              <Link href={`/u/${p.usuario}`} className={s.link}><strong>{p.nome}</strong> <span className={s.muted}>@{p.usuario}</span></Link>
              {p.detalhe ? <p className={s.detalhe}>{p.detalhe}</p> : null}
            </div>
            {!p.ehEu ? <BotaoSeguir id={p.id} nome={p.nome} inicial={p.euSigo} /> : null}
          </li>
        ))}
      </ul>
      {falhou ? <ErrorState titulo="Não foi possível carregar mais" acao={<Button variant="secondary" onClick={() => void mais()}>Tentar de novo</Button>} /> : null}
      {cursor && !falhou ? (
        <div className={s.mais}>
          <Button variant="secondary" onClick={() => void mais()} disabled={carregando}>
            {carregando ? <Spinner /> : null} {carregando ? "Carregando…" : "Ver mais"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
