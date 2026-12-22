"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Input } from "@/components/ui";
import { cx } from "@/components/ui/cx";
import { concederOrganizador, revogarOrganizador } from "./acoes";
import type { OrganizadorEvento } from "./dados";
import s from "./eventos.module.css";

const fmt = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Sao_Paulo" });

export function GerirOrganizadores({ organizadores }: { organizadores: OrganizadorEvento[] }) {
  const router = useRouter();
  const [usuario, setUsuario] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);

  async function conceder(e: React.FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setMsg(null);
    const r = await concederOrganizador(usuario).catch(() => ({ ok: false as const, motivo: "indisponivel" as const }));
    setOcupado(false);
    if (r.ok) {
      setUsuario("");
      setMsg({ ok: true, texto: "Permissão concedida." });
      router.refresh();
      return;
    }
    setMsg({ ok: false, texto: r.motivo === "invalido" ? "Informe um @usuário válido." : r.motivo === "nao_encontrado" ? "Não há membro ativo com esse @usuário." : "Não foi possível agora. Tente de novo." });
  }

  async function revogar(perfil: string) {
    setOcupado(true);
    setMsg(null);
    const r = await revogarOrganizador(perfil).catch(() => ({ ok: false }));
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
          <div><Button type="submit" loading={ocupado} disabled={usuario.trim() === ""}>Conceder</Button></div>
        </div>
      </form>
      <p role="status" className={msg ? (msg.ok ? s.ok : s.erro) : "sr-only"}>{msg?.texto ?? ""}</p>
      <section className={s.painel} aria-labelledby="organizadores-titulo">
        <h2 id="organizadores-titulo">Organizadores de eventos</h2>
        {organizadores.length === 0 ? <p>Nenhum organizador ainda.</p> : (
          <ul className={s.edicoes}>
            {organizadores.map((x) => (
              <li key={x.perfilId} className={s.linhaEdicao}>
                <span><strong>{x.nome}</strong><small>@{x.usuario} · desde {fmt.format(new Date(x.concedidoEm))}</small></span>
                <button type="button" className={cx(s.botao, s.mini, s.perigo)} disabled={ocupado} onClick={() => void revogar(x.perfilId)}>Remover</button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
