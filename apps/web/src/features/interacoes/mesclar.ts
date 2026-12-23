import type { ComentarioView } from "./tipos";

// Junta o que veio do servidor com o que já estava na tela (sem repetir ids), mantendo a ordem do servidor.
// O que só existe na tela (comentário recém-enviado) vai para o fim; o servidor vence nos que existem nos dois.
export function mesclar(servidor: ComentarioView[], local: ComentarioView[]): ComentarioView[] {
  const ids = new Set(servidor.map((c) => c.id));
  return [...servidor, ...local.filter((c) => !ids.has(c.id))];
}
