"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar, Dialog, EmptyState, Spinner } from "@/components/ui";
import { quemReagiu, type PessoaReacao } from "./acoes";
import { emojiDaReacao, rotuloDaReacao } from "./reacoes-tipos";
import s from "./interacoes.module.css";

type Estado = { carregando: true } | { carregando: false; erro: true } | { carregando: false; erro: false; pessoas: PessoaReacao[] };

// Quem reagiu a um post ou comentário. Montado só quando aberto: carrega a cada abertura (sempre atual); o texto dos nomes é escapado pelo React.
export function ListaReacoes({ onFechar, tipo, alvoId }: { onFechar: () => void; tipo: "post" | "comentario"; alvoId: string }) {
  const [estado, setEstado] = useState<Estado>({ carregando: true });

  useEffect(() => {
    let ativo = true;
    quemReagiu(tipo, alvoId)
      .then((r) => { if (ativo) setEstado(r.ok ? { carregando: false, erro: false, pessoas: r.pessoas } : { carregando: false, erro: true }); })
      .catch(() => { if (ativo) setEstado({ carregando: false, erro: true }); });
    return () => { ativo = false; };
  }, [tipo, alvoId]);

  return (
    <Dialog aberto onFechar={onFechar} titulo="Quem reagiu">
      {estado.carregando ? (
        <p role="status"><Spinner /> Carregando…</p>
      ) : estado.erro ? (
        <p role="alert">Não foi possível carregar agora. Tente de novo.</p>
      ) : estado.pessoas.length === 0 ? (
        <EmptyState titulo="Ninguém reagiu ainda" />
      ) : (
        <ul className={s.quemReagiu}>
          {estado.pessoas.map((p) => (
            <li key={p.perfilId} className={s.quemItem}>
              <Avatar nome={p.nome} size={40} usuario={p.usuario} perfilId={p.perfilId} />
              <Link href={`/u/${p.usuario}`} onClick={onFechar} className={s.quemLink}>
                <strong>@{p.usuario}</strong>
                <span className={s.quemNome}>{p.nome}{p.eu ? " (você)" : ""}</span>
              </Link>
              <span className={s.quemEmoji} role="img" aria-label={rotuloDaReacao(p.reacao) ?? "reação"}>{emojiDaReacao(p.reacao)}</span>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
