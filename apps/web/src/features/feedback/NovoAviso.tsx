"use client";

import { usePathname } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, Dialog, IconFlag, Input, Textarea, useToast } from "@/components/ui";
import { abrirTicket } from "./acoes";
import { DESCRICAO_MAX, TITULO_MAX, TIPOS_TICKET, type TipoTicket } from "./tipos";
import s from "./feedback.module.css";

// Botão "Novo aviso" da página /sugestoes: abre um diálogo para enviar sugestão ou avisar de um problema (v2.0: sem botão flutuante).
// Só guarda o caminho da página (sem query).
export function NovoAviso() {
  const caminho = usePathname();
  const { avisar } = useToast();
  const [aberto, setAberto] = useState(false);
  const [tipo, setTipo] = useState<TipoTicket>("sugestao");
  const [titulo, setTitulo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  function fechar() { setAberto(false); setErro(null); }
  function enviar() {
    setErro(null);
    iniciar(async () => {
      const r = await abrirTicket(tipo, titulo, descricao, caminho);
      if (!r.ok) { setErro(r.erro); return; }
      setTitulo(""); setDescricao(""); setAberto(false);
      avisar("Recebemos seu aviso. Obrigado!");
    });
  }

  return (
    <>
      <Button onClick={() => setAberto(true)} aria-haspopup="dialog"><IconFlag size={20} /> Novo aviso</Button>
      <Dialog
        aberto={aberto}
        onFechar={fechar}
        titulo="Sugestão ou problema"
        acoes={<>
          <Button variant="ghost" onClick={fechar}>Cancelar</Button>
          <Button onClick={enviar} loading={pendente}>Enviar</Button>
        </>}
      >
        <fieldset className={s.tipos}>
          <legend>O que você quer enviar?</legend>
          {TIPOS_TICKET.map((t) => (
            <label key={t.valor} className={s.tipo}>
              <input type="radio" name="tipo-ticket" value={t.valor} checked={tipo === t.valor} onChange={() => setTipo(t.valor)} />
              {t.rotulo}
            </label>
          ))}
        </fieldset>
        <Input label="Título" value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={TITULO_MAX} autoComplete="off" />
        <Textarea
          label={tipo === "bug" ? "O que aconteceu? Em que tela?" : "Conte a sua ideia"}
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
          maxLength={DESCRICAO_MAX}
          rows={5}
        />
        {erro ? <p className={s.erro} role="alert">{erro}</p> : null}
        <p className={s.meta}>Não escreva senhas nem dados pessoais.</p>
      </Dialog>
    </>
  );
}
