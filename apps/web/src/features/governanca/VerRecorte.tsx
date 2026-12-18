"use client";

import { useState } from "react";
import { Button } from "@/components/ui";
import { quandoAbsoluto } from "@/features/feed/tempo";
import { verRecorteMensagem, type RecorteMensagem } from "./acoes";
import s from "./governanca.module.css";

// Admin: só o recorte da mensagem denunciada. Cada clique é uma leitura registrada na auditoria (o banco grava antes de devolver).
// O texto é renderizado como texto puro (React escapa); nada de HTML do usuário.
export function VerRecorte({ denuncia }: { denuncia: string }) {
  const [estado, setEstado] = useState<"fechado" | "carregando" | "aberto" | "indisponivel" | "erro">("fechado");
  const [linhas, setLinhas] = useState<RecorteMensagem[]>([]);
  const [ate, setAte] = useState<string>("");

  async function ver() {
    setEstado("carregando");
    const r = await verRecorteMensagem(denuncia).catch(() => ({ ok: false as const, indisponivel: false }));
    if (!r.ok) return setEstado(r.indisponivel ? "indisponivel" : "erro");
    setLinhas(r.recorte);
    setAte(r.retidoAte);
    setEstado("aberto");
  }

  if (estado === "aberto") {
    return (
      <div className={s.recorte}>
        <ol className={s.recorteLista} aria-label="Mensagens do recorte">
          {linhas.map((m, i) => (
            <li key={i} className={m.denunciada ? s.recorteDenunciada : undefined}>
              <span className={s.meta}>@{m.autor} · {quandoAbsoluto(m.criada_em)}{m.denunciada ? " · denunciada" : ""}</span>
              <p className={s.recorteTexto}>{m.texto ?? "(mensagem apagada)"}</p>
            </li>
          ))}
        </ol>
        <p className={s.meta}>O recorte é apagado em {quandoAbsoluto(ate)}.</p>
      </div>
    );
  }
  return (
    <div>
      <Button variant="secondary" onClick={() => void ver()} loading={estado === "carregando"}>Ler recorte (fica registrado na auditoria)</Button>
      {estado === "indisponivel" ? <p className={s.erro} role="alert">O recorte não está mais disponível (expirou ou foi apagado).</p> : null}
      {estado === "erro" ? <p className={s.erro} role="alert">Não foi possível abrir agora. Confirme o 2FA e tente de novo.</p> : null}
    </div>
  );
}
