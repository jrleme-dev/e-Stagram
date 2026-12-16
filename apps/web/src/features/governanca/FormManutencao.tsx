"use client";

import { useActionState } from "react";
import { Button, Textarea } from "@/components/ui";
import { definirManutencao } from "./acoes";
import { MOTIVO_ADMIN_MAX, type EstadoAdmin } from "./tipos";
import s from "./governanca.module.css";

// Um botão só, conforme o estado atual: "Ativar" (pede confirmação) ou "Desativar".
export function FormManutencao({ ativa }: { ativa: boolean }) {
  const [estado, enviar, pendente] = useActionState<EstadoAdmin, FormData>(definirManutencao, {});
  return (
    <form action={enviar}>
      <input type="hidden" name="ativar" value={ativa ? "0" : "1"} />
      <Textarea label="Motivo (vai para a auditoria)" name="motivo" rows={2} maxLength={MOTIVO_ADMIN_MAX} required />
      {ativa ? null : (
        <label className={s.opcao}>
          <input type="checkbox" name="confirmar" />
          <span>Entendi: o site inteiro e o app ficam indisponíveis para todos até eu desativar.</span>
        </label>
      )}
      {estado.erro ? <p className={s.erro} role="alert">{estado.erro}</p> : null}
      {estado.ok ? <p className={s.sucesso} role="status">{estado.ok}</p> : null}
      <div className={s.acoes} style={{ marginTop: "var(--space-3)" }}>
        <Button type="submit" variant={ativa ? "primary" : "danger"} loading={pendente}>
          {ativa ? "Desativar manutenção" : "Ativar manutenção"}
        </Button>
      </div>
    </form>
  );
}
