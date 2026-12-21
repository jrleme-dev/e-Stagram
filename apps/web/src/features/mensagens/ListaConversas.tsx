"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Avatar, EmptyState } from "@/components/ui";
import { sondarLista } from "./acoes";
import { useMensagensNaoLidas } from "./ContadorMensagens";
import { useListaOcultas } from "./ListaOcultas";
import { INTERVALO_LISTA_MS, type ConversaView } from "./tipos";
import s from "./mensagens.module.css";

// A lista é atualizada por consulta a cada 30 s, só com a aba visível (sem Realtime: a sessão é cookie HttpOnly).
export function ListaConversas({ iniciais }: { iniciais: ConversaView[] }) {
  const [itens, setItens] = useState(iniciais);
  const [busca, setBusca] = useState("");
  const [soNaoLidas, setSoNaoLidas] = useState(false);
  const aberta = usePathname().split("/")[2];
  const { definir } = useMensagensNaoLidas();
  const { ocultas } = useListaOcultas();

  useEffect(() => {
    let parado = false;
    const checar = async () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      const novas = await sondarLista().catch(() => null);
      if (parado || !novas) return;
      setItens(novas);
      definir(novas.filter((c) => !c.silenciada).reduce((t, c) => t + c.naoLidas, 0));
    };
    const id = setInterval(() => void checar(), INTERVALO_LISTA_MS);
    document.addEventListener("visibilitychange", checar);
    return () => {
      parado = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", checar);
    };
  }, [definir]);

  const presentes = ocultas.size ? itens.filter((c) => !ocultas.has(c.id)) : itens;
  if (presentes.length === 0) {
    return <EmptyState titulo="Nenhuma conversa" texto="Quem você segue e também segue você pode trocar mensagens. Abra o perfil da pessoa e toque em Mensagem." />;
  }

  // Filtro local só pelo nome já carregado; não consulta o servidor nem guarda o que foi digitado.
  const termo = busca.trim().toLocaleLowerCase("pt-BR");
  const porAba = soNaoLidas ? presentes.filter((c) => c.naoLidas > 0) : presentes;
  const visiveis = termo ? porAba.filter((c) => `${c.nome ?? ""} ${c.usuario ?? ""}`.toLocaleLowerCase("pt-BR").includes(termo)) : porAba;

  return (
    <>
      <div className={s.cabecaLista}>
        <h2 className={s.titulo}>Caixa de entrada</h2>
        <span className={s.contagem}>{presentes.length} {presentes.length === 1 ? "conversa" : "conversas"}</span>
      </div>
      <div className={s.pesquisa}>
        <label htmlFor="pesquisa-conversas" className="sr-only">Pesquisar conversa</label>
        <input id="pesquisa-conversas" type="search" value={busca} onChange={(e) => setBusca(e.target.value.slice(0, 80))} placeholder="Pesquisar conversas" autoComplete="off" />
      </div>
      <div className={s.abas} role="group" aria-label="Filtrar conversas">
        <button type="button" className={s.aba} aria-pressed={!soNaoLidas} onClick={() => setSoNaoLidas(false)}>Todas</button>
        <button type="button" className={s.aba} aria-pressed={soNaoLidas} onClick={() => setSoNaoLidas(true)}>Não lidas</button>
      </div>
      <div className={s.rolagemLista}>
        {visiveis.length === 0 ? <p className={s.semResultado} role="status">Nenhuma conversa encontrada.</p> : null}
        <ul className={s.lista}>
          {visiveis.map((c) => {
            const nome = c.nome ?? "Conta indisponível";
            const previa = c.ultimaRemovida ? "Mensagem apagada" : `${c.ultimaMinha ? "Você: " : ""}${c.ultimoTexto ?? ""}`;
            const nova = c.naoLidas > 0;
            return (
              <li key={c.id} className={s.item} data-nova={nova && !c.silenciada ? "" : undefined} data-ativa={aberta === c.id ? "" : undefined}>
                <Link href={`/mensagens/${c.id}`} className={s.link} aria-current={aberta === c.id ? "page" : undefined}>
                  <Avatar nome={nome} size={48} usuario={c.usuario ?? undefined} perfilId={c.outroId ?? undefined} />
                  <span className={s.texto}>
                    <span className={s.linha}>
                      <span className={`${s.nome} ${c.indisponivel ? s.indisponivel : ""}`}>{nome}</span>
                      <span className={s.quando}>{c.quando}</span>
                    </span>
                    <span className={s.linha2}>
                      <span className={s.previa} data-nova={nova ? "" : undefined}>{previa}</span>
                      {nova ? (
                        <span className={s.selo} data-silenciada={c.silenciada ? "" : undefined}>
                          <span aria-hidden="true">{c.naoLidas > 99 ? "99+" : c.naoLidas}</span>
                          <span className="sr-only">{c.silenciada ? "Silenciada, " : ""}{c.naoLidas} {c.naoLidas === 1 ? "não lida" : "não lidas"}</span>
                        </span>
                      ) : c.silenciada ? <span className={s.mini}>Silenciada</span> : null}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}
