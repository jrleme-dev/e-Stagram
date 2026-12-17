"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Avatar, IconButton, IconPencil, IconTrash, Spinner } from "@/components/ui";
import { enviarFoto, removerFoto } from "./configuracoes";
import type { ResultadoFoto } from "./config-tipos";
import s from "./config.module.css";

const MENSAGENS = {
  imagem: "Não foi possível usar essa imagem. Use JPEG, PNG ou WebP de até 4 MB.",
  limite: "Muitas trocas em pouco tempo. Tente de novo mais tarde.",
  indisponivel: "Não foi possível salvar agora. Tente de novo.",
} as const;

export function FotoPerfil({ nome, usuario, temFoto }: { nome: string; usuario: string; temFoto: boolean }) {
  const router = useRouter();
  const seletor = useRef<HTMLInputElement>(null);
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState<{ tipo: "erro" | "ok"; texto: string } | null>(null);
  // Muda a URL da imagem depois de trocar, para não ficar presa no cache curto do navegador.
  const [versao, setVersao] = useState(0);

  async function concluir(r: ResultadoFoto, sucesso: string) {
    setOcupado(false);
    if (r.ok) {
      setMsg({ tipo: "ok", texto: sucesso });
      setVersao((v) => v + 1);
      router.refresh();
    } else setMsg({ tipo: "erro", texto: MENSAGENS[r.motivo] });
  }

  async function escolher(e: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0];
    e.target.value = "";
    if (!arquivo) return;
    if (!arquivo.type.startsWith("image/") || arquivo.size > 4 * 1024 * 1024) return setMsg({ tipo: "erro", texto: MENSAGENS.imagem });
    setOcupado(true);
    setMsg(null);
    const fd = new FormData();
    fd.set("foto", arquivo);
    await concluir(await enviarFoto(fd).catch(() => ({ ok: false as const, motivo: "indisponivel" as const })), "Foto atualizada.");
  }

  async function remover() {
    setOcupado(true);
    setMsg(null);
    await concluir(await removerFoto().catch(() => ({ ok: false as const, motivo: "indisponivel" as const })), "Foto removida.");
  }

  return (
    <div className={s.foto}>
      <Avatar nome={nome} size={96} usuario={usuario} versao={versao} />
      <div className={s.fotoAcoes}>
        <div className={s.fotoBotoes}>
          <IconButton
            label={temFoto || versao > 0 ? "Trocar foto" : "Escolher foto"}
            icon={ocupado ? <Spinner /> : <IconPencil />}
            onClick={() => seletor.current?.click()}
            disabled={ocupado}
            aria-busy={ocupado || undefined}
          />
          {temFoto || versao > 0 ? <IconButton label="Remover foto" variant="danger" icon={<IconTrash />} onClick={() => void remover()} disabled={ocupado} /> : null}
        </div>
        <input ref={seletor} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={escolher} aria-label="Arquivo da foto de perfil" />
        <p className={s.dica}>A foto vira um quadrado e os dados do arquivo (como o local) são apagados. Os membros do grupo a veem.</p>
        {msg ? <p className={msg.tipo === "erro" ? s.erro : s.ok} role={msg.tipo === "erro" ? "alert" : "status"}>{msg.texto}</p> : null}
      </div>
    </div>
  );
}
