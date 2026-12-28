"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Dialog, IconPencil } from "@/components/ui";
import { CampoAniversario } from "@/features/aniversarios/CampoAniversario";
import type { DataAniversario } from "@/features/aniversarios/tipos";
import { FormPerfil } from "./FormPerfil";
import { FotoPerfil } from "./FotoPerfil";
import s from "./config.module.css";

type Props = { nome: string; usuario: string; bio: string; cargo: string; setor: string; temFoto: boolean; aniversario: DataAniversario | null };

// Edição no próprio perfil: reaproveita os mesmos formulários (e as mesmas ações e regras do banco) das Preferências.
// Só aparece para quem é dono do perfil; quem decide o que pode mudar continua sendo o banco.
export function EditarPerfil(props: Props) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);

  function aoSalvar(novo: string) {
    // O @usuario muda o endereço do perfil: segue para o novo, senão atualiza a tela em volta.
    if (novo && novo !== props.usuario) router.replace(`/u/${encodeURIComponent(novo)}`);
    else router.refresh();
  }

  return (
    <>
      <Button onClick={() => setAberto(true)} aria-haspopup="dialog"><IconPencil size={20} /> Editar perfil</Button>
      <Dialog aberto={aberto} onFechar={() => setAberto(false)} titulo="Editar perfil">
        <div className={s.dialogoPerfil}>
          <FotoPerfil nome={props.nome} usuario={props.usuario} temFoto={props.temFoto} />
          <FormPerfil nome={props.nome} usuario={props.usuario} bio={props.bio} cargo={props.cargo} setor={props.setor} aoSalvar={aoSalvar} />
          <section className={s.secaoAniversario} aria-labelledby="editar-aniv">
            <h3 id="editar-aniv">Aniversário (opcional)</h3>
            <CampoAniversario inicial={props.aniversario} aoMudar={() => router.refresh()} />
          </section>
        </div>
      </Dialog>
    </>
  );
}
