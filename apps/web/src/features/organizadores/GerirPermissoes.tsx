"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Button, Input } from "@/components/ui";
import { concederEditor, revogarEditor } from "@/features/agenda/acoes";
import type { EditorAgenda } from "@/features/agenda/dados";
import { concederOrganizador, revogarOrganizador } from "@/features/eventos/acoes";
import type { OrganizadorEvento } from "@/features/eventos/dados";
import { juntarPermissoes, mensagemConcessao, PERMISSOES, ROTULO_PERMISSAO, type Permissao, type ResultadoConceder } from "./logica";
import s from "./organizadores.module.css";

const fmt = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Sao_Paulo" });
const INDISPONIVEL: ResultadoConceder = { ok: false, motivo: "indisponivel" };

// Quem pode criar eventos e publicar a Agenda. O banco decide e audita (só administrador com 2FA); a tela só chama.
export function GerirPermissoes({ organizadores, editores }: { organizadores: OrganizadorEvento[]; editores: EditorAgenda[] }) {
  const router = useRouter();
  const [usuario, setUsuario] = useState("");
  const [marcadas, setMarcadas] = useState<Record<Permissao, boolean>>({ eventos: true, agenda: false });
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const pessoas = useMemo(() => juntarPermissoes(organizadores, editores), [organizadores, editores]);
  const pedidas = PERMISSOES.filter((p) => marcadas[p]);

  async function conceder(e: React.FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setMsg(null);
    const resultados: ResultadoConceder[] = [];
    for (const p of pedidas) {
      const chamar = p === "eventos" ? concederOrganizador : concederEditor;
      resultados.push(await chamar(usuario).catch(() => INDISPONIVEL));
    }
    setOcupado(false);
    const m = mensagemConcessao(pedidas, resultados);
    setMsg(m);
    if (resultados.some((r) => r.ok)) {
      if (m.ok) setUsuario("");
      router.refresh();
    }
  }

  async function revogar(perfil: string, p: Permissao) {
    setOcupado(true);
    setMsg(null);
    const r = await (p === "eventos" ? revogarOrganizador : revogarEditor)(perfil).catch(() => ({ ok: false }));
    setOcupado(false);
    setMsg(r.ok ? { ok: true, texto: "Permissão removida." } : { ok: false, texto: "Não foi possível remover agora." });
    if (r.ok) router.refresh();
  }

  return (
    <div className={s.pagina}>
      <form className={s.painel} onSubmit={(e) => void conceder(e)}>
        <h2>Conceder permissão</h2>
        <div className={s.campos}>
          <Input label="@usuário do membro" value={usuario} maxLength={30} autoCapitalize="none" autoCorrect="off" spellCheck={false} onChange={(e) => setUsuario(e.target.value)} required />
          <fieldset className={s.marcas}>
            <legend>Pode</legend>
            <label className={s.marca}>
              <input type="checkbox" checked={marcadas.eventos} onChange={(e) => setMarcadas((m) => ({ ...m, eventos: e.target.checked }))} />
              <span><strong>Mais eventos</strong>: até 10 por dia e sem teto de eventos em andamento (todo membro já cria 1 por dia e até 2 em andamento).</span>
            </label>
            <label className={s.marca}>
              <input type="checkbox" checked={marcadas.agenda} onChange={(e) => setMarcadas((m) => ({ ...m, agenda: e.target.checked }))} />
              <span><strong>Publicar a Agenda diária</strong> e as Agendas Especiais.</span>
            </label>
          </fieldset>
          <div><Button type="submit" loading={ocupado} disabled={usuario.trim() === "" || pedidas.length === 0}>Conceder</Button></div>
        </div>
      </form>
      <p role="status" className={msg ? (msg.ok ? s.ok : s.erro) : "sr-only"}>{msg?.texto ?? ""}</p>
      <section className={s.painel} aria-labelledby="organizadores-titulo">
        <h2 id="organizadores-titulo">Quem tem permissão</h2>
        {pessoas.length === 0 ? <p className={s.vazio}>Ninguém além dos administradores.</p> : (
          <ul className={s.lista}>
            {pessoas.map((x) => (
              <li key={x.perfilId} className={s.pessoa}>
                <span><strong>{x.nome}</strong><small>@{x.usuario}</small></span>
                <ul className={s.permissoes} aria-label={`Permissões de @${x.usuario}`}>
                  {PERMISSOES.filter((p) => x.desde[p]).map((p) => (
                    <li key={p} className={s.permissao}>
                      <span>{ROTULO_PERMISSAO[p]} · desde {fmt.format(new Date(x.desde[p] as string))}</span>
                      <button type="button" disabled={ocupado} aria-label={`Remover "${ROTULO_PERMISSAO[p]}" de @${x.usuario}`} onClick={() => void revogar(x.perfilId, p)}>Remover</button>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
