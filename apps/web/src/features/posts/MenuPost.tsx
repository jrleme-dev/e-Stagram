"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, Dialog, IconButton, IconPencil, IconSave, IconTrash, MenuAcoes, Spinner, type ItemMenu } from "@/components/ui";
import { editarPost, removerPost } from "./acoes";
import s from "./posts.module.css";

const LIMITE = 280;
const contar = (t: string) => Array.from(t).length;

type Props = { id: string; texto: string; podeEditar: boolean; aposExcluir: "atualizar" | "feed" };

// Editar (janela de 30 min) e excluir. A permissão real é do banco: o botão some quando não cabe, mas o servidor revalida.
export function MenuPost({ id, texto, podeEditar, aposExcluir }: Props) {
  const router = useRouter();
  const [editando, setEditando] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const [novo, setNovo] = useState(texto);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const n = contar(novo);

  function abrirEdicao() {
    setNovo(texto);
    setErro(null);
    setEditando(true);
  }

  function salvar() {
    setErro(null);
    iniciar(async () => {
      const r = await editarPost(id, novo);
      if (r.ok) {
        setEditando(false);
        router.refresh();
      } else {
        setErro(r.erro);
      }
    });
  }

  function excluir() {
    setErro(null);
    iniciar(async () => {
      const r = await removerPost(id);
      if (r.ok) {
        setExcluindo(false);
        if (aposExcluir === "feed") router.push("/feed");
        else router.refresh();
      } else {
        setErro(r.erro);
      }
    });
  }

  const itens: ItemMenu[] = [
    ...(podeEditar ? [{ rotulo: "Editar", icone: <IconPencil size={20} />, aoSelecionar: abrirEdicao }] : []),
    { rotulo: "Excluir", icone: <IconTrash size={20} />, perigo: true, aoSelecionar: () => { setErro(null); setExcluindo(true); } },
  ];

  return (
    <>
      <MenuAcoes label="Mais ações do post" itens={itens} />

      <Dialog
        aberto={editando}
        onFechar={() => setEditando(false)}
        titulo="Editar post"
        acoes={
          <>
            <Button variant="secondary" onClick={() => setEditando(false)} disabled={pendente}>Cancelar</Button>
            <IconButton label="Salvar" variant="primary" icon={pendente ? <Spinner /> : <IconSave />} onClick={salvar} disabled={pendente || n > LIMITE} aria-busy={pendente || undefined} />
          </>
        }
      >
        <label htmlFor={`editar-${id}`} className="sr-only">Texto do post</label>
        <textarea
          id={`editar-${id}`}
          className={s.texto}
          rows={5}
          value={novo}
          onChange={(e) => setNovo(e.target.value)}
          aria-describedby={`editar-contador-${id}`}
          aria-invalid={n > LIMITE || undefined}
        />
        <p id={`editar-contador-${id}`} className={s.contador} data-alerta={n >= LIMITE - 20 || undefined}>
          {n}/{LIMITE}{n > LIMITE ? " · acima do limite" : ""}
        </p>
        <p className={s.dica}>Só o texto pode ser editado, e só nos primeiros 30 minutos. O post ficará marcado como editado.</p>
        {erro ? <p className={s.erro} role="alert">{erro}</p> : null}
      </Dialog>

      <Dialog
        aberto={excluindo}
        onFechar={() => setExcluindo(false)}
        titulo="Excluir este post?"
        acoes={
          <>
            <Button variant="secondary" onClick={() => setExcluindo(false)} disabled={pendente}>Cancelar</Button>
            <IconButton label="Excluir" variant="danger" icon={pendente ? <Spinner /> : <IconTrash />} onClick={excluir} disabled={pendente} aria-busy={pendente || undefined} />
          </>
        }
      >
        <p>O post deixará de aparecer para todas as pessoas. Essa ação não pode ser desfeita.</p>
        {erro ? <p className={s.erro} role="alert">{erro}</p> : null}
      </Dialog>
    </>
  );
}
