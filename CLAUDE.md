# e-Stagram — instruções para o Claude

Rede social fechada (só por convite), estilo Instagram/X. Especificação completa em `docs/ESPECIFICACAO.md`; ela prevalece sobre qualquer suposição. Idioma de código, comentários e commits: português (nomes de tabelas e colunas em português, como no restante do ecossistema do autor).

## Estrutura
- `apps/web`: Next.js (App Router) + TypeScript. **Esta versão do Next tem mudanças incompatíveis; leia `node_modules/next/dist/docs/` antes de escrever código de Next.** Veja também `apps/web/AGENTS.md`.
- `supabase/migrations`: migrations SQL versionadas. `supabase/tests`: testes SQL de RLS e funções.
- `.scratch/e-stagram/issues`: tickets por fatia (00 a 06). Um commit por ticket, mensagem citando o número.
- `apps/android`: só na fase 2.

## Regras
- Toda tabela tem RLS e testes de RLS no mesmo ticket que a cria. Sem teste de RLS, o ticket não está pronto.
- O cliente nunca decide permissão, limite ou contador: isso é do banco (funções `security definer` com `set search_path = ''`, triggers).
- Segredos: nunca no repositório nem no chat. `service_role`, senhas e tokens ficam só em segredos de servidor (Vercel e Supabase). A chave publicável pode ir no cliente.
- O projeto Supabase `fcobditnjyivfesshxio` é o **dev**. Não aplique nada em produção; ela ainda não existe.
- Fora da v1 (não implementar sem pedir): DM, repost, hashtags, menções, busca de posts, vídeo/GIF/áudio, perfil privado, algoritmo, push, login corporativo, moderador, comentário encadeado, curtida em comentário.
- Antes de concluir um ticket: `npm run lint`, `npm run typecheck`, `npm run build`. Sem force push nem reescrita de histórico.
