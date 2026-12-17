"use client";

import { useActionState, useState } from "react";
import { Button, Input, Select } from "@/components/ui";
import { SETORES } from "@/lib/setores";
import { criarConvite, reemitirConvite } from "./acoes";
import type { EstadoForm } from "./estado";
import s from "./acesso.module.css";

// O link completo é montado no navegador (origem atual): o servidor só devolve o caminho com o token.
// O token aparece uma única vez; depois só o hash existe no banco.
export function LinkConvite({ caminho, rotulo }: { caminho: string; rotulo?: string }) {
  const [copiado, setCopiado] = useState(false);
  const link = typeof window === "undefined" ? caminho : `${window.location.origin}${caminho}`;
  return (
    <div className={s.linkConvite} role="status">
      <p className={s.texto}>{rotulo ?? "Convite criado. Copie o link e envie à pessoa — ele não será mostrado de novo."}</p>
      <code>{link}</code>
      <Button
        variant="secondary"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(link);
            setCopiado(true);
          } catch {
            setCopiado(false);
          }
        }}
      >
        {copiado ? "Copiado" : "Copiar link"}
      </Button>
    </div>
  );
}

export function FormConvite() {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(criarConvite, {});
  return (
    <form action={acao} className={s.form}>
      <Input label="E-mail da pessoa convidada" name="email" type="email" required maxLength={254} defaultValue={estado.campos?.email} autoComplete="off" />
      <Input label="Cargo (opcional)" name="cargo" maxLength={60} defaultValue={estado.campos?.cargo} />
      <Select label="Setor (opcional)" name="setor" defaultValue={estado.campos?.setor ?? ""}>
        <option value="">Não informar</option>
        {SETORES.map((x) => <option key={x} value={x}>{x}</option>)}
      </Select>
      <Input label="@usuario reservado (opcional)" name="usuario" maxLength={30} autoCapitalize="none" spellCheck={false} defaultValue={estado.campos?.usuario} hint="Guarda esse @usuario para a pessoa convidada." />
      {estado.erro ? <p className={s.erro} role="alert">{estado.erro}</p> : null}
      <Button type="submit" loading={pendente}>Criar convite</Button>
      {estado.caminhoConvite ? <LinkConvite caminho={estado.caminhoConvite} /> : null}
    </form>
  );
}

export function BotaoReemitir({ id }: { id: string }) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(reemitirConvite, {});
  return (
    <form action={acao}>
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="secondary" loading={pendente}>Reemitir</Button>
      {estado.erro ? <p className={s.erro} role="alert">{estado.erro}</p> : null}
      {estado.caminhoConvite ? <LinkConvite caminho={estado.caminhoConvite} rotulo="Novo link (o anterior foi revogado):" /> : null}
    </form>
  );
}
