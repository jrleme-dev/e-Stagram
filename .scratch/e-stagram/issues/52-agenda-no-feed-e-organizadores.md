# 52 — Aviso da Agenda no feed, aba única de Organizadores e espaçamento do 2FA (23/12/2026)

**Status (23/12/2026): 52a (banco), 52b (web) e 52c (Android) implementados e testados localmente. A migration `20261223100000_agenda_aviso_feed.sql` NÃO foi aplicada na produção** (só quando o dono pedir; avaliar manutenção ligada e rodar os advisors depois).

## Pedidos do dono
1. Quando uma Agenda é publicada, aparece no feed Geral um post simples, com destaque, avisando que foi criada a Agenda, com um botão que leva até ela.
2. Administração (web e app): a aba **Organizadores** passa a conceder e revogar também a permissão de publicar a Agenda diária (além de criar eventos).
3. Tela de confirmação do código 2FA: o botão estava colado nos campos dos números.

## Decisões
- O aviso é um **post do sistema** ligado à edição (`post.agenda_id`, único, `on delete cascade`): sem autor visível, sem menu de post, com curtir e comentar como qualquer post. O banco o cria dentro de `agenda_publicar` (o cliente nunca decide).
- Só entra no feed Geral enquanto `data >= hoje` (Brasília); depois some do Geral, mas continua acessível pelo detalhe. Substituir a Diária do dia não duplica o aviso. **Atualizado no ticket 66**: edição de data passada também gera o aviso, e o Geral o mostra até o fim do dia da data OU do dia da última publicação ou troca, o que for mais tarde.
- Texto de reserva legível ("Agenda Diária de DD/MM/AAAA" / "Agenda Especial: título") para versões antigas do app.
- Quem remove o aviso é o administrador (moderação, com 2FA e auditoria); excluir a edição apaga o aviso junto.
- Organizadores: uma só tela e uma só lista por pessoa, com as duas permissões (checkbox "Criar eventos" e "Agenda diária") e revogação separada por permissão. As funções do banco continuam as de antes (`evento_*_organizador`, `agenda_*_editor`); `/admin/eventos` e `/admin/agenda` redirecionam para `/admin/organizadores`.
- Android: o app ainda **não tem tela de Agenda** (49f pendente), então o botão "Abrir a Agenda" abre `${SITE_URL}/agenda/<id>` no navegador (só com UUID válido e site https).

## Tickets
- **52a, banco**: coluna e gatilho `post_agenda_protegido`, `private.agenda_aviso`, `private.agenda_criar_aviso`, `agenda_publicar`, `feed_posts` (coluna `agenda`), `posts_novos`, `moderar_remover_post`. Teste SQL `supabase/tests/agenda_aviso_feed.test.sql` (transação revertida): anônimo, membro, suspenso, editor, admin; feed Geral/Seguindo/Perfil/detalhe; gatilho; data passada; substituição; remoção por admin (aal2) e auditoria; cascata ao excluir a edição.
- **52b, web**: `CartaoAvisoAgenda`, `parseAvisoAgenda`, destaque animado reaproveitado, página `/admin/organizadores`, correção do espaçamento do 2FA (`formMfa`).
- **52c, Android**: `PostFeed.agenda`, cartão do aviso com destaque e botão, `listarEditoresAgenda`/`concederEditorAgenda`/`revogarEditorAgenda`, aba Organizadores unificada, testes `AgendaAvisoTest` (app 0.6.1, código 18, a gerar quando o dono for instalar).
