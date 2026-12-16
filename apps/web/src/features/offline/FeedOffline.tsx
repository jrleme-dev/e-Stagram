"use client";

import { useMemo, useSyncExternalStore } from "react";
import { Avatar, Button, EmptyState, IconInfo } from "@/components/ui";
import { useOnline } from "@/lib/conectividade";
import { CHAVE_SNAPSHOT, analisarSnapshot, lerBrutoValido, type PostSalvo } from "./snapshot";
import s from "./offline.module.css";
import social from "@/components/social/social.module.css";

// O localStorage não avisa mudanças na mesma aba; basta ler uma vez por montagem e reler se outra aba mexer.
function assinar(cb: () => void) {
  const f = (e: StorageEvent) => { if (e.key === null || e.key === CHAVE_SNAPSHOT) cb(); };
  window.addEventListener("storage", f);
  return () => window.removeEventListener("storage", f);
}

function Salvo({ p }: { p: PostSalvo }) {
  return (
    <li className={s.post}>
      <div className={social.postHead}>
        <Avatar nome={p.autor.nome} size={40} />
        <div className={social.postWho}>
          <p className={social.postName}><strong>{p.autor.nome}</strong> <span className={social.muted}>@{p.autor.usuario}</span></p>
          <p className={social.caption}>
            {p.autor.cargo ? <>{p.autor.cargo} · </> : null}{p.quandoAbsoluto}{p.editado ? " · editado" : ""}
          </p>
        </div>
      </div>
      {/* Texto do usuário sempre como texto (React escapa); nunca como HTML. */}
      {p.texto ? <p className={social.postBody}>{p.texto}</p> : null}
      {p.imagens > 0 ? <p className={social.caption}>{p.imagens === 1 ? "1 imagem não fica salva offline." : `${p.imagens} imagens não ficam salvas offline.`}</p> : null}
      {p.curtidas !== undefined || p.comentarios !== undefined ? (
        <p className={social.caption}>{p.curtidas ?? 0} curtidas · {p.comentarios ?? 0} comentários</p>
      ) : null}
    </li>
  );
}

const fmt = new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeStyle: "short", timeZone: "America/Sao_Paulo" });

// Somente leitura, sem nenhuma ação de escrita. Mostra o que o aparelho guardou da última visita (até 24 h).
export function FeedOffline() {
  const online = useOnline();
  const bruto = useSyncExternalStore(assinar, () => lerBrutoValido(Date.now()), () => null);
  const snap = useMemo(() => analisarSnapshot(bruto), [bruto]);

  return (
    <>
      <div className={s.aviso} role="status">
        <IconInfo size={20} />
        <p>
          {online
            ? "Você está online de novo."
            : snap
              ? `Você está offline. Exibindo o último feed salvo (${fmt.format(new Date(snap.salvoEm))}).`
              : "Você está offline."}
        </p>
      </div>

      {snap ? (
        <>
          <h2 className="sr-only">Último feed salvo ({snap.aba === "seguindo" ? "Seguindo" : "Geral"})</h2>
          {snap.posts.length === 0 ? (
            <EmptyState titulo="O último feed salvo estava vazio" />
          ) : (
            <ul className={s.lista}>{snap.posts.map((p) => <Salvo key={p.id} p={p} />)}</ul>
          )}
        </>
      ) : (
        <EmptyState
          titulo="Nada salvo para mostrar offline"
          texto="Abra o feed com internet para o app guardar os posts mais recentes por até 24 horas."
        />
      )}
      <div className={s.acoes}>
        {/* Recarrega a página: se ela foi aberta em /feed e a conexão voltou, o feed real aparece. */}
        <Button onClick={() => window.location.reload()}>{online ? "Recarregar" : "Tentar de novo"}</Button>
      </div>
    </>
  );
}
