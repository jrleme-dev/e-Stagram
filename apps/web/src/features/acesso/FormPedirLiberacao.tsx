"use client";

import { useActionState } from "react";
import { Button, Input } from "@/components/ui";
import { pedirLiberacaoSenha } from "./acoes";
import type { EstadoForm } from "./estado";
import s from "./acesso.module.css";

// "Ainda não tem o código?": avisa o administrador. A resposta é a mesma para qualquer @usuário (não revela quem é membro).
export function FormPedirLiberacao() {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(pedirLiberacaoSenha, {});
  return (
    <form action={acao} className={s.form} aria-labelledby="pedir-titulo">
      <h2 id="pedir-titulo" className={s.subtitulo}>Ainda não tem o código?</h2>
      <p className={s.texto}>Avise o administrador pelo e-Stagram. Ele recebe o seu pedido, confirma que é você por outro canal e libera o código.</p>
      <Input label="Seu @usuário" name="usuario" autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={31} defaultValue={estado.campos?.usuario} />
      {estado.erro ? <p className={s.erro} role="alert">{estado.erro}</p> : null}
      {estado.enviado ? (
        <p className={s.texto} role="status">Pedido enviado. Se esse @usuário for de um membro, o administrador foi avisado. Combine com ele como receber o código.</p>
      ) : null}
      <Button type="submit" variant="secondary" block loading={pendente}>Avisar o administrador</Button>
    </form>
  );
}
