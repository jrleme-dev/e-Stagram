"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Dialog } from "@/components/ui";
import { excluirEdicao, duplicarEdicao } from "./acoes";
import s from "./agenda.module.css";

export function ExcluirEdicao({ id, publicada, rotulo }: { id: string; publicada: boolean; rotulo: string }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState(false);

  async function apagar() {
    setOcupado(true);
    setErro(false);
    const r = await excluirEdicao(id).catch(() => ({ ok: false }));
    if (r.ok) {
      setAberto(false);
      router.push("/agenda/editor");
      router.refresh();
      return;
    }
    setOcupado(false);
    setErro(true);
  }

  return (
    <>
      <button type="button" className={`${s.mini} ${s.miniPerigo}`} onClick={() => setAberto(true)}>Excluir{publicada ? " edição" : ""}</button>
      <Dialog
        aberto={aberto} onFechar={() => setAberto(false)} titulo="Excluir esta edição?"
        acoes={<><Button variant="secondary" onClick={() => setAberto(false)} disabled={ocupado}>Cancelar</Button><Button variant="danger" onClick={() => void apagar()} loading={ocupado}>Excluir</Button></>}
      >
        <p>
          {publicada
            ? `“${rotulo}” sai do ar para todos, e as respostas do quiz e os avisos dela são apagados. Os números do perfil de quem respondeu permanecem. Não dá para desfazer.`
            : `O rascunho “${rotulo}” será apagado. Não dá para desfazer.`}
        </p>
        <p role="alert" className={erro ? s.erro : "sr-only"}>{erro ? "Não foi possível excluir agora. Tente de novo." : ""}</p>
      </Dialog>
    </>
  );
}

export function NovaVersao({ id }: { id: string }) {
  const router = useRouter();
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState(false);
  async function criar() {
    setOcupado(true);
    setErro(false);
    const r = await duplicarEdicao(id).catch(() => null);
    if (r?.ok) {
      router.push(`/agenda/editor/${r.id}`);
      return;
    }
    setOcupado(false);
    setErro(true);
  }
  return (
    <>
      <Button variant="secondary" loading={ocupado} onClick={() => void criar()}>Criar nova versão para corrigir</Button>
      <p role="alert" className={erro ? s.erro : "sr-only"}>{erro ? "Não foi possível criar a nova versão agora." : ""}</p>
    </>
  );
}
