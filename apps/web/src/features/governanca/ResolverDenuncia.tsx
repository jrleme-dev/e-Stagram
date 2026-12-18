"use client";

import { useActionState, useState } from "react";
import { Button, Textarea } from "@/components/ui";
import { resolverDenuncia } from "./acoes";
import { MOTIVO_ADMIN_MAX, type EstadoAdmin, type TipoAlvoAdmin } from "./tipos";
import s from "./governanca.module.css";

// Resolve todas as denúncias abertas do mesmo alvo de uma vez. Cada decisão exige um motivo e vai para a auditoria.
export function ResolverDenuncia({ id, tipo }: { id: string; tipo: TipoAlvoAdmin }) {
  const [estado, acao, pendente] = useActionState<EstadoAdmin, FormData>(resolverDenuncia, {});
  const [decisao, setDecisao] = useState<"procedente" | "improcedente">("procedente");
  const [a, setA] = useState<"nenhuma" | "remover_conteudo" | "suspender_autor">("nenhuma");

  if (estado.ok) return <p className={s.sucesso} role="status">{estado.ok}</p>;

  return (
    <form action={acao} className={s.fieldset}>
      <input type="hidden" name="id" value={id} />
      <fieldset className={s.fieldset}>
        <legend className={s.legenda}>Decisão</legend>
        <label className={s.opcao}>
          <input type="radio" name="decisao" value="procedente" checked={decisao === "procedente"} onChange={() => setDecisao("procedente")} />
          <span>Procedente</span>
        </label>
        <label className={s.opcao}>
          <input type="radio" name="decisao" value="improcedente" checked={decisao === "improcedente"} onChange={() => { setDecisao("improcedente"); setA("nenhuma"); }} />
          <span>Improcedente (nada a fazer)</span>
        </label>
      </fieldset>
      {decisao === "procedente" ? (
        <fieldset className={s.fieldset}>
          <legend className={s.legenda}>O que fazer?</legend>
          <label className={s.opcao}>
            <input type="radio" name="acao" value="nenhuma" checked={a === "nenhuma"} onChange={() => setA("nenhuma")} />
            <span>Só registrar</span>
          </label>
          {tipo !== "perfil" ? (
            <label className={s.opcao}>
              <input type="radio" name="acao" value="remover_conteudo" checked={a === "remover_conteudo"} onChange={() => setA("remover_conteudo")} />
              <span>{tipo === "mensagem" ? "Apagar a mensagem denunciada (fica a marca \"mensagem apagada\")" : "Remover o conteúdo (a pessoa é avisada)"}</span>
            </label>
          ) : null}
          <label className={s.opcao}>
            <input type="radio" name="acao" value="suspender_autor" checked={a === "suspender_autor"} onChange={() => setA("suspender_autor")} />
            <span>Suspender a pessoa</span>
          </label>
        </fieldset>
      ) : (
        <input type="hidden" name="acao" value="nenhuma" />
      )}
      <Textarea label="Motivo (vai para a auditoria)" name="motivo" rows={2} maxLength={MOTIVO_ADMIN_MAX} required />
      {estado.erro ? <p className={s.erro} role="alert">{estado.erro}</p> : null}
      <div className={s.acoes}>
        <Button type="submit" loading={pendente}>Resolver</Button>
      </div>
    </form>
  );
}
