"use client";

import { useActionState, useState } from "react";
import { Button, Dialog, Input } from "@/components/ui";
import { excluirMinhaConta } from "./acoes";
import type { EstadoAdmin } from "./tipos";
import s from "./governanca.module.css";

function Formulario({ fechar }: { fechar: () => void }) {
  const [estado, enviar, pendente] = useActionState<EstadoAdmin, FormData>(excluirMinhaConta, {});
  return (
    <form action={enviar}>
      <p>
        Sua conta, seus posts, comentários, curtidas, seguidores e arquivos serão apagados agora, de uma vez. Isso não pode ser desfeito.
        Fica apenas um registro técnico, sem seus dados pessoais.
      </p>
      <Input label="Sua senha" name="senha" type="password" autoComplete="current-password" required maxLength={200} />
      <label className={s.opcao} style={{ margin: "var(--space-3) 0" }}>
        <input type="checkbox" name="confirmar" />
        <span>Entendi que a exclusão é imediata e definitiva.</span>
      </label>
      {estado.erro ? <p className={s.erro} role="alert">{estado.erro}</p> : null}
      <div className={s.acoes} style={{ marginTop: "var(--space-3)" }}>
        <Button variant="secondary" onClick={fechar} disabled={pendente}>Cancelar</Button>
        <Button type="submit" variant="danger" loading={pendente}>Excluir minha conta</Button>
      </div>
    </form>
  );
}

export function ExcluirConta() {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <Button variant="danger" onClick={() => setAberto(true)}>Excluir minha conta</Button>
      <Dialog aberto={aberto} onFechar={() => setAberto(false)} titulo="Excluir minha conta?">
        {aberto ? <Formulario fechar={() => setAberto(false)} /> : null}
      </Dialog>
    </>
  );
}
