"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Input } from "@/components/ui";
import { concederEditor, revogarEditor } from "./acoes";
import type { EditorAgenda } from "./dados";
import s from "./agenda.module.css";

const fmt = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Sao_Paulo" });

export function GerirEditores({ editores }: { editores: EditorAgenda[] }) {
  const router = useRouter();
  const [usuario, setUsuario] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);

  async function conceder(e: React.FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setMsg(null);
    const r = await concederEditor(usuario).catch(() => ({ ok: false as const, motivo: "indisponivel" as const }));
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
    const r = await revogarEditor(perfil).catch(() => ({ ok: false }));
    setOcupado(false);
    setMsg(r.ok ? { ok: true, texto: "Permissão removida." } : { ok: false, texto: "Não foi possível remover agora." });
    if (r.ok) router.refresh();
  }

  return (
    <>
      <form className={s.painel} onSubmit={(e) => void conceder(e)}>
        <h2>Conceder permissão</h2>
        <div className={s.campos}>
          <Input label="@usuário do membro" value={usuario} maxLength={30} autoCapitalize="none" autoCorrect="off" spellCheck={false} onChange={(e) => setUsuario(e.target.value)} required />
          <div><Button type="submit" loading={ocupado} disabled={usuario.trim() === ""}>Conceder</Button></div>
        </div>
      </form>
      <p role="status" className={msg ? (msg.ok ? s.texto : s.erro) : "sr-only"}>{msg?.texto ?? ""}</p>
      <section className={s.painel} aria-labelledby="editores-titulo">
        <h2 id="editores-titulo">Editores da Agenda</h2>
        {editores.length === 0 ? <p className={s.texto}>Nenhum editor além dos administradores.</p> : (
          <ul className={s.edicoes}>
            {editores.map((x) => (
              <li key={x.perfilId} className={s.linhaEdicao}>
                <span><strong>{x.nome}</strong><small>@{x.usuario} · desde {fmt.format(new Date(x.concedidoEm))}</small></span>
                <button type="button" className={`${s.mini} ${s.miniPerigo}`} disabled={ocupado} onClick={() => void revogar(x.perfilId)}>Remover</button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
