# 69. Aniversários (28/12/2026)

Pedido do dono: exibir os aniversariantes do mês e, no dia do aniversário, um aviso animado no feed Geral, mostrado uma única vez. Aprovado em grill (Q1 a Q15) e liberado para implementar em 28/12/2026 (16:07), junto com um documento técnico (`docs/ANIVERSARIOS.md`).

## Decisões aprovadas
- **Dado (Q1, Q2, Q10)**: só dia e mês, sem ano, opcional. Quem preenche é a própria pessoa: campo "Preencha sua data de aniversário" no popup do boletim deste deploy (fechar ou "Agora não" conta como lido e nunca pergunta de novo), campo em "Editar perfil" (editar ou apagar quando quiser), campo opcional no cadastro de novos membros e exibição no perfil. O admin nunca preenche pela pessoa.
- **Visibilidade (Q3, Q9)**: só a própria pessoa e quem tem seguimento mútuo (`private.sao_mutuos`) veem a data, em todo lugar (perfil, menu do mês, cartão do dia, notificação). Quem não é mútuo não vê nada. Suspensos e anonimizados somem das listas; a conta excluída leva os dados.
- **Menu (Q4, Q11)**: "Aniversariantes do mês" (web: item no menu lateral e rota própria; Android: item de menu). Mês atual agrupado por dia (avatar, nome, dia), setas para mês anterior e seguinte, aniversariante de hoje destacado com atalho para o cartão. Sem post mensal no dia 1.
- **Cartão do dia (Q5 a Q8, Q12)**: um post de sistema no Geral por pessoa; com 3 ou mais pessoas no mesmo dia, um cartão agrupado. Criado às 00:05 (Brasília) pelo pg_cron e fica no Geral até 23:59 daquele dia. Avatar grande, texto fixo "Hoje é aniversário de {nome}", convite para parabenizar nos comentários; balões e confete (arte própria, diferente do tema "Aniversário" dos posts) em dois ciclos quando o cartão aparece, depois para; sem animação com "Remover animações". A animação toca uma vez por pessoa (estado `visto` guardado no banco, vale em web e Android). Curtir e comentar liberados; a pessoa pode ocultar o próprio cartão. Horário de Brasília para todos; 29/02 comemora em 28/02 nos anos não bissextos.
- **Aviso (Q13)**: notificação no app para os mútuos ("Hoje é aniversário de X"), respeitando quem silenciou a pessoa (`instant_silenciado`); nada especial para o aniversariante; sem push.
- **Limites (Q14)**: um cartão por pessoa por ano; no máximo 3 alterações da data em 30 dias (contadas no banco; apagar não conta). Exceção do dono: se a pessoa salva a data de hoje, o cartão nasce na hora, uma vez por ano; fora isso só o job das 00:05 gera cartões.
- **Ciclo de vida (Q15)**: o cartão sai do Geral à meia-noite; um job apaga o post (com reações e comentários) 3 dias depois; nas abas "seguindo" e "perfil" nunca aparece; no detalhe fica disponível até a limpeza.

## Fatias
- **69a banco**: `20261228160000_aniversarios_enum.sql` (valor `aniversario` em `tipo_notificacao`, arquivo separado porque um valor novo de enum não pode ser usado na transação que o cria) e `20261228160100_aniversarios.sql`; teste `supabase/tests/aniversarios.test.sql`. **Aplicadas na produção em 28/12/2026** (boletim `2026.12.28.5`).
- **69b web**, **69c Android** (sem APK, o dono compila no aparelho), documento técnico `docs/ANIVERSARIOS.md`.

## Banco (resumo)
Tabelas `private.aniversario`, `aniversario_alteracao`, `aniversario_ano` (registro do ano, sem FK para o post, sobrevive à limpeza), `aniversario_cartao`, `aniversario_cartao_pessoa`, `aniversario_cartao_visto`; todas com RLS ligada, sem política e sem grant. Funções públicas (só `authenticated`): `aniversario_definir`, `aniversario_remover`, `aniversario_do_perfil`, `aniversariantes_do_mes`, `aniversario_marcar_visto`, `aniversario_ocultar_cartao`; `feed_posts` ganha a coluna `aniversario jsonb`. `post_select` e `private.post_visivel` passam a exigir `aniversario_cartao_ok(id)` (impede que não mútuos descubram o cartão lendo `public.post` direto, comentando, curtindo ou listando reações). Gatilho `post_cartao_protegido`: a autora do cartão não edita nem remove (usa "ocultar"). Gatilho de anonimização apaga os dados. Crons: `aniversario-cartoes` (03:05 UTC), `aniversario-cartoes-reforco` (09:05 UTC) e `aniversario-limpar` (06:40 UTC).

Códigos de erro novos: `aniversario_invalido`, `limite_aniversario` (reaproveita `sem_permissao`, `alvo_nao_encontrado`, `post_nao_encontrado`).

## Limitações aceitas
- No cartão agrupado o autor do post é a primeira pessoa; se ela for suspensa, o cartão some para todos.
- Apagar a data oculta o cartão do ano; cadastrar de novo no mesmo ano não o reexibe.
- Mudar a data depois de já ter ganhado o cartão do ano não gera segundo cartão.
- O cartão gerado na hora é sempre individual.
- O teste SQL foi executado na produção, em transação revertida, trocando só o literal `'aniversario'` (tipo da notificação) por um valor de enum já existente; o valor real é exercitado no deploy, com a migration do enum aplicada antes.

## Ordem de deploy (quando o dono pedir)
Manutenção ligada, migration do enum, migration principal, advisors, boletim com o campo de aniversário, push, deploy web, manutenção desligada, conferência. A migration precede o deploy do web e a distribuição do APK.
