# e-Stagram — Especificação v1

Rede social no estilo Instagram/X, fechada e só por convite. Projeto de estudo e portfólio com uso real. O público são pessoas da empresa, mas o projeto é independente e voluntário, sem vínculo oficial. "e-Stagram" é nome de trabalho (pode mudar).

Decisões confirmadas em 2026-12-15 (entrevista Q1–Q33). A cópia de referência fica no projeto "Insights" (`e-stagram-especificacao.md`).

## 1. Produto
- Escala: até algumas centenas de membros. Fechado por convite, sem decisões que impeçam abrir depois (paginação por cursor, índices, limites por usuário).
- Post híbrido: texto até 280 caracteres + até 4 imagens opcionais, com texto alternativo opcional.
- Feed: abas "Seguindo" e "Geral", sempre cronológicas, sem algoritmo.
- Seguir unilateral; perfis públicos dentro do grupo.
- Interações: curtir post, comentar (um nível, até 500 caracteres), notificações dentro do app.
- Edição: texto do post por 30 min com marca "editado"; imagens não editáveis; exclusão lógica (`deleted_at`).
- Perfil: nome, @usuario, foto, bio até 160, cargo e setor livres e opcionais (sem verificação). Diretório com busca por nome/@usuario. E-mail visível só ao admin.

## 2. Acesso e governança
- Único admin: o operador. Convite (revisado em 23/12/2026, ticket 56) é um **link de uso único, sem e-mail**, expira em 7 dias: o admin gera, copia e envia como quiser, e a pessoa informa o próprio e-mail no cadastro (digitado duas vezes; o Auth ainda exige confirmar o e-mail; o convite guarda o e-mail de quem usou, visível só ao admin). Convites antigos, presos a e-mail, continuam valendo. O token é aleatório (só o hash é guardado); o envio por e-mail depende de um serviço de SMTP futuro. O admin pode revogar e reemitir convites. O primeiro admin é criado por um convite gerado no editor SQL do Supabase (`private.criar_convite_inicial_admin`).
- Cadastro barrado no banco: gatilho em `auth.users` só aceita conta com convite válido (e e-mail igual, se o convite for preso a e-mail), @usuario livre e consentimento vigente; sem isso o Auth falha, mesmo com cadastro público ligado.
- Recuperação de senha (sem e-mail: o admin libera no painel um código de 6 dígitos de uso único, válido por 30 minutos, e o membro troca a senha em "Esqueceu sua senha?" na web ou no app; a senha nova é criada na web em `/redefinir-senha`; conta com 2FA precisa do código; troca derruba todas as sessões; resposta igual exista a conta ou não). Sem método alternativo de 2FA na v1 (a decidir depois). 2FA por TOTP de 6 dígitos; funções de admin exigem `aal2`.
- Login por e-mail OU @usuário + senha (mín. 8; revisado em 23/12/2026, ticket 58). O e-mail nunca é entregue a quem não provou a senha: o banco só o devolve ao cliente depois de conferir a senha da própria conta, com limite de 10 erros por @usuário em 15 minutos (o login por e-mail segue disponível). 2FA obrigatória ao admin, opcional aos membros.
- @usuario (revisado em 2026-12-15, estilo Instagram): 3 a 30 caracteres, minúsculas, números, `_` e `.` (sem ponto no início, no fim ou duplo), único, troca a cada 30 dias. Nomes de sistema (admin, suporte, estagram, etc.) são reservados; o convite pode reservar um @usuario específico para a pessoa convidada (ex.: o admin com `junior.leme`).
- Limites no banco: 30 posts/hora, 10 comentários/minuto.
- Editar comentário (ticket 60): só o autor, nos primeiros 30 minutos (como no post), com marca "editado"; 10 edições/minuto; novas @marcações da edição notificam só quem ainda não estava marcado (teto de 5 por comentário e 30 por dia, os mesmos). Comentário e resposta aparecem na hora para quem enviou, sem recarregar a página.
- Denúncias: membro denuncia post, comentário ou perfil; fila no painel do admin; remoção/suspensão/reativação com motivo; tudo em `log_auditoria`.
- Offboarding: desativação bloqueia login e revoga sessões; conteúdo oculto por padrão; admin pode anonimizar ou apagar; membro pode pedir exclusão total.
- LGPD: termo de uso e aviso de privacidade no primeiro acesso (versão e data em `consentimento`); o termo diz que o projeto é independente e que o operador responde pelos dados. Sem DM, logo o admin não lê nada além do que todos veem.

## 3. Tecnologia
- Um projeto Supabase (Postgres + RLS, Auth, Storage, Realtime, Edge Functions) para web e Android. Só existe o ambiente de **produção** (`nmgeoffslepvnayrqypt`, São Paulo): o projeto dev (`fcobditnjyivfesshxio`) foi descartado em 16/12/2026. Testes SQL rodam na produção só em transação revertida; testes de interface e E2E usam o Supabase local ou servidores falsos.
- Web/PWA em Next.js na Vercel primeiro (GitHub Pages descartado em 2026-12-15: sem cabeçalhos de segurança/CSP e sessão em localStorage). Android nativo (Kotlin/Compose, supabase-kt) e push (web push + FCM) na fase 2.
- Mídia: JPEG/PNG/WebP, lado máx. 1600 px, ~5 MB, redimensionada no cliente, EXIF removido, bucket privado com URLs assinadas. Sem vídeo ou áudio. GIF (ticket 64, aprovado pelo dono): um GIF animado por post, anexado como arquivo (até 3 MB e 120 quadros), regravado no servidor como WebP animado de até 640 px; não mistura com outras imagens e não há busca de GIFs de serviços externos.
- Entidades: `perfil`, `convite`, `post`, `post_imagem`, `comentario`, `curtida`, `seguidor`, `notificacao`, `denuncia`, `consentimento`, `log_auditoria`. Contadores em colunas atualizadas por trigger. Feed = consulta SQL com cursor (`created_at`, `id`).
- Tempo real: só notificações e aviso "ver novos posts".
- Notificações: novo seguidor, curtida (agrupada por post), comentário, avisos de moderação; "marcar tudo como lido"; apagadas após 90 dias.
- Monorepo: `apps/web`, `apps/android` (fase 2), `supabase/` (migrations e testes). CI no GitHub Actions. Tickets em `.scratch/e-stagram/issues/`.
- Operação: logs/advisors do Supabase e alertas da Vercel por e-mail. Plano gratuito no desenvolvimento; Pro antes do primeiro convite real (confirmar preço).

## 4. Qualidade
- Testes SQL de RLS e funções em toda fatia que cria tabela (`supabase/tests`); unitários da lógica pura; Playwright só em convite, cadastro, postar e denunciar.
- Todas as telas: estados vazio, carregamento, erro e offline (offline só leitura, com último feed em cache).
- Acessibilidade: contraste AA, teclado, leitor de tela, TalkBack; texto alternativo opcional nas imagens.
- Tema claro, escuro e do sistema. Identidade visual do zero, definida na fatia 1 com tokens compartilhados entre web e Android.

## 5. Fatias
0. Base: monorepo, Supabase dev e prod, CI.
1. Design: tokens e componentes.
2. Acesso: convite, cadastro, login, 2FA do admin, termo, perfil.
3. Publicar e ver: post com imagens, feed Seguindo e Geral, perfil público.
4. Interações: seguir, curtir, comentar, notificações.
5. Governança: denúncias, painel do admin, auditoria, desativação.
6. Acabamento da PWA: instalável, offline básico, acessibilidade.
Fase 2: Android nativo e push (push na web já feito na fatia 9).

## 6. Fora da v1
Mensagens diretas, repost, hashtags, busca de posts, vídeo, áudio, busca de GIFs em serviço externo, perfil privado, recomendação por algoritmo, push, login corporativo, papel de moderador, comentário encadeado, curtida em comentário.

## Fatia 7 — Instants (aprovada em 2026-12-15)
Foto tirada na hora, enviada aos seguidores mútuos, vista uma vez por destinatário, expira em 24 h, reação só com emoji, desfazer em 10 s. Depois da fatia 6. Desenho, riscos e limites (captura de tela não é bloqueável na web) em `.scratch/e-stagram/issues/07-instants.md`.

## Fatia 12 — Menções (aprovada em 2026-12-16)
`@usuario` no texto do post marca apenas quem se segue mutuamente com o autor (ticket 61; não mútuo é ignorado em silêncio e não aparece nas sugestões). O administrador com 2FA marca qualquer membro ativo sem seguir e é o único que pode usar `@todos` (avisa todos os ativos; 3 vezes por 24 h; auditado). Máximo de 5 pessoas por post e 30 marcações por dia por autor. A pessoa marcada recebe aviso no sino e push (preferência "Menções"); o `@` vira link para o perfil. Análise de riscos em `.scratch/e-stagram/issues/12-mencoes.md`.

## Ticket 47 — Aviso de pedido de senha, Administração no app, imagens inteiras
- Quem esqueceu a senha pode tocar em "Avisar o administrador" (web e app); a resposta é sempre a mesma. Cada admin ativo recebe um aviso (sino e push) que abre Administração, Membros, onde há a fila "Pedidos de troca de senha"; liberar o código encerra o pedido. Limites: 1 pedido aberto por pessoa, 10/h por origem, 40/h no total.
- O app Android tem a Administração (Membros, Denúncias, Convites, Tickets, Auditoria, Manutenção) para o admin, no menu da conta. Fica só na web: apagar membro por completo e ver foto de Instant.
- Imagens de post aparecem inteiras (sem corte): uma imagem usa a proporção real; várias ficam na grade.

## Ticket 48 — Mensagens diretas (desenho aprovado em 2026-12-18, ainda não implementado)
Mensagens 1:1 só com texto, entre seguidores mútuos; bloqueio de pessoas junto; responder, editar por 30 minutos e apagar; confirmação de leitura opcional; contador próprio no menu e push sem conteúdo. O admin não lê conversas: só o recorte de 20 mensagens de uma denúncia, guardado por 30 dias e auditado. Sem criptografia ponta a ponta (os termos dizem que o texto fica legível no banco). Desenho completo e ordem dos tickets em `.scratch/e-stagram/issues/48-mensagens-diretas.md`.
