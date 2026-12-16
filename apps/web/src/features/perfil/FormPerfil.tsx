"use client";

import { useActionState, useState } from "react";
import { Button, Input, Textarea } from "@/components/ui";
import { salvarPerfil } from "./configuracoes";
import { contarPontos, LIMITE_BIO, LIMITE_CARGO_SETOR, LIMITE_NOME, type EstadoConfig } from "./config-tipos";
import s from "./config.module.css";

type Props = { nome: string; usuario: string; bio: string; cargo: string; setor: string };

export function FormPerfil(inicial: Props) {
  const [estado, acao, pendente] = useActionState<EstadoConfig, FormData>(salvarPerfil, {});
  const [bio, setBio] = useState(inicial.bio);
  const n = contarPontos(bio);
  return (
    <form action={acao} className={s.form}>
      <Input label="Nome" name="nome" defaultValue={inicial.nome} required maxLength={LIMITE_NOME * 2} autoComplete="name" />
      <Input
        label="@usuario"
        name="usuario"
        defaultValue={inicial.usuario}
        required
        maxLength={30}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        hint="3 a 30 caracteres: letras minúsculas, números, _ e . Só pode ser trocado uma vez a cada 30 dias."
      />
      <Textarea
        label="Bio"
        name="bio"
        rows={3}
        value={bio}
        onChange={(e) => setBio(e.target.value)}
        error={n > LIMITE_BIO ? `Até ${LIMITE_BIO} caracteres.` : undefined}
        hint={`${n}/${LIMITE_BIO}`}
      />
      <Input label="Cargo (opcional)" name="cargo" defaultValue={inicial.cargo} maxLength={LIMITE_CARGO_SETOR * 2} autoComplete="organization-title" />
      <Input label="Setor (opcional)" name="setor" defaultValue={inicial.setor} maxLength={LIMITE_CARGO_SETOR * 2} />
      {estado.erro ? <p className={s.erro} role="alert">{estado.erro}</p> : null}
      {estado.ok ? <p className={s.ok} role="status">{estado.ok}</p> : null}
      <div><Button type="submit" loading={pendente} disabled={n > LIMITE_BIO}>Salvar perfil</Button></div>
    </form>
  );
}
