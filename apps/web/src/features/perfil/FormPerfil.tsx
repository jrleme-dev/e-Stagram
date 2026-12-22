"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Button, Input, Select, Textarea } from "@/components/ui";
import { SETORES } from "@/lib/setores";
import { salvarPerfil } from "./configuracoes";
import { contarPontos, LIMITE_BIO, LIMITE_CARGO_SETOR, LIMITE_NOME, type EstadoConfig } from "./config-tipos";
import s from "./config.module.css";

type Props = { nome: string; usuario: string; bio: string; cargo: string; setor: string; /** Chamado depois de salvar, com o @usuario que ficou valendo. */ aoSalvar?: (usuario: string) => void };

export function FormPerfil({ aoSalvar, ...inicial }: Props) {
  const [estado, acao, pendente] = useActionState<EstadoConfig, FormData>(salvarPerfil, {});
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!estado.ok || !aoSalvar) return;
    const novo = form.current?.elements.namedItem("usuario");
    aoSalvar(novo instanceof HTMLInputElement ? novo.value.trim().toLowerCase() : inicial.usuario);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só reage ao resultado de um salvamento
  }, [estado]);
  const [bio, setBio] = useState(inicial.bio);
  const n = contarPontos(bio);
  return (
    <form ref={form} action={acao} className={s.form}>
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
      <Select label="Setor (opcional)" name="setor" defaultValue={inicial.setor}>
        <option value="">Não informar</option>
        {/* Um setor antigo (texto livre de antes da lista) continua aparecendo até a pessoa escolher outro. */}
        {inicial.setor && !(SETORES as readonly string[]).includes(inicial.setor) ? <option value={inicial.setor}>{inicial.setor}</option> : null}
        {SETORES.map((x) => <option key={x} value={x}>{x}</option>)}
      </Select>
      {estado.erro ? <p className={s.erro} role="alert">{estado.erro}</p> : null}
      {estado.ok ? <p className={s.ok} role="status">{estado.ok}</p> : null}
      <div><Button type="submit" loading={pendente} disabled={n > LIMITE_BIO}>Salvar perfil</Button></div>
    </form>
  );
}
