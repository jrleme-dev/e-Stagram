import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// Ticket 63: o número de mensagens não lidas aparece em Conversas (e só lá); Notificações conta só avisos do sino.
const ler = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");

test("cada item de menu usa o seu contador", () => {
  const nav = ler("../../components/shell/NavLinks.tsx");
  assert.match(nav, /id === "notificacoes"\) return <BadgeNaoLidas \/>/);
  assert.match(nav, /id === "conversas"\) return <BadgeMensagens \/>/);
});

test("o ícone de Conversas balança quando há mensagem não lida (web)", () => {
  assert.match(ler("../../components/shell/NavLinks.tsx"), /d\.id === "conversas" \? <IconeConversas/);
  assert.match(ler("../../components/shell/AppShell.tsx"), /<IconeConversas className=\{s\.icone\}>/);
  const css = ler("../../components/shell/shell.module.css");
  assert.match(css, /\.icone\[data-nova\] \{ animation: chamar/);
  assert.match(css, /:root\[data-quieto\] \.icone\[data-nova\] \{ animation: none/);
});

test("enviar uma mensagem não gera linha em notificacao (o contador do sino não a inclui)", () => {
  const sql = ler("../../../../../supabase/migrations/20261218150100_mensagens.sql");
  const ini = sql.indexOf("create function public.enviar_mensagem");
  const fim = sql.indexOf("\n$$;", ini);
  assert.ok(ini > 0 && fim > ini);
  assert.doesNotMatch(sql.slice(ini, fim), /notificacao/i);
});
