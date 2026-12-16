# Checklist de produção (antes do primeiro convite real)

Este roteiro é do **dono**: assinatura, cobrança e criação do projeto de produção são ações que só você faz. O desenvolvimento só aplica algo em produção quando você pede. O projeto dev (`fcobditnjyivfesshxio`) foi **descartado** em 16/12/2026; só existe a **produção**, é `nmgeoffslepvnayrqypt` (São Paulo): em 16/12/2026 recebeu as 25 migrations, os advisors foram conferidos, os baldes `posts`, `instants` e `avatares` (privados), as Edge Functions `limpar-instants` e `enviar-push` (Verify JWT desligado), as URLs e tokens no Vault, as chaves VAPID e o cron `limpar-instants` (a cada 15 min). Falta, só pelo painel: SMTP, modelo de e-mail, Site URL, MFA, variáveis da Vercel e o primeiro admin.

Marque cada item. Se algo falhar, não convide ninguém até resolver.

## 1. Supabase (projeto novo, plano Pro)

- [ ] Assinar o plano **Pro** da organização (necessário para a proteção contra senha vazada, backups diários e para o projeto não pausar por inatividade). Confirmar o preço na tela de assinatura.
- [ ] Criar um **projeto novo** (feito; o dev não existe mais), com região próxima dos membros (América do Sul, se houver) e senha do banco forte, guardada só em gerenciador de senhas.
- [ ] Aplicar as migrations **na ordem** (pasta `supabase/migrations`, 25 arquivos, de `..._base.sql` a `..._mencoes_sugerir_volatil.sql`). Pelo painel: SQL Editor, um arquivo por vez. Nunca editar uma migration já aplicada: correção vira migration nova.
- [ ] Rodar os testes de `supabase/tests/*.test.sql` no projeto de produção **só em transação revertida** (o script termina com `raise exception 'TESTES_OK_REVERTIDO'`; esse erro final é o sucesso), com e-mails `@teste.invalid`, sem supor tabelas vazias, e depois confira que não sobrou schema `teste`, usuário ou convite de teste.
- [ ] Rodar os **advisors** (Security e Performance) e tratar o que aparecer. Aceitos e conhecidos: RPCs `security definer` intencionais (execução revogada de `public`), `convite` e `limite_uso` com RLS sem política (acesso só por função). A proteção contra senha vazada deve **deixar de aparecer** no Pro (ver item 2).
- [ ] Conferir se os baldes `posts`, `instants` e `avatares` existem, são **privados** e têm as políticas das migrations `posts`, `instants` e `perfil_foto`.

### Instants: limpeza automática (extensões, função e URL)

- [ ] A migration `..._instants_agendamento_limpeza.sql` liga `pg_cron` e `pg_net` e **gera sozinha, dentro do banco, o token** da limpeza (Vault). Nada a copiar.
- [ ] **Publicar a Edge Function** `limpar-instants` (versão atual: também limpa fotos de perfil sem uso e arquivos órfãos de posts) (código em `supabase/functions/limpar-instants/index.ts`) no projeto de produção, com *Verify JWT* **desligado** (ela confere o token do banco por conta própria). Pelo painel: Edge Functions, Deploy a new function, colar o arquivo.
- [ ] No SQL Editor, gravar a URL da função no Vault: `select vault.create_secret('https://<ref-do-projeto-de-producao>.supabase.co/functions/v1/limpar-instants', 'limpeza_instants_url');`. Sem esse segredo o job não faz nada e os arquivos expirados **não são apagados**.
- [ ] Conferir: `curl -i -X POST https://<ref>.supabase.co/functions/v1/limpar-instants` deve devolver **401**; em `cron.job` deve existir `limpar-instants`; depois de 15 min, `select status_code from net._http_response order by created desc limit 1;` deve mostrar 200.
- [ ] **Push na web (fatia 9)**: a migration `..._push_web.sql` gera sozinha, no banco, o token `push_token`. Publicar a Edge Function `enviar-push` (`supabase/functions/enviar-push/index.ts`) com *Verify JWT* **desligado**; gravar a URL no Vault: `select vault.create_secret('https://<ref>.supabase.co/functions/v1/enviar-push', 'push_enviar_url');`; depois rodar `select private.garantir_vapid();` (a função gera o par VAPID e guarda a privada no Vault; nunca copie a chave). Opcional: segredo `vapid_assunto` (um `mailto:` ou `https://` de contato; padrão é a página do projeto). Conferir: `curl -i -X POST .../enviar-push` deve dar **401**; `select public.vapid_obter()` só funciona como `service_role`.
- [ ] Testar a **entrega real** em um celular (Android/Chrome ou iPhone com o app instalado): Configurações > Notificações no aparelho > Ligar, e pedir a outro membro para curtir/seguir. O teste automático só cobre até a Edge Function.

## 2. Authentication (painel do projeto de produção)

Seguir `docs/SUPABASE-CONFIG.md` e conferir:

- [ ] E-mail e senha ligados; todos os outros provedores e *Anonymous sign-ins* desligados. **Mantenha *Allow new users to sign up* LIGADO**: o cadastro por convite usa `auth.signUp`; quem bloqueia cadastro sem convite é o gatilho do banco (`cadastro_validar`).
- [ ] **MFA TOTP** ligado (enroll e verify). Sem isso o admin não chega ao 2FA.
- [ ] **Site URL** e **Redirect URLs** só com o domínio de produção (sem `localhost` e sem curingas amplos).
- [ ] **Proteção contra senha vazada** ligada (só Pro).
- [ ] Limites de taxa de autenticação nos padrões ou mais restritos.
- [ ] **Recuperação de senha (ticket 14)**: no Supabase, *Authentication → Email Templates → Reset Password*, troque o link por `<a href="{{ .SiteURL }}/redefinir-senha?token_hash={{ .TokenHash }}&type=recovery">Criar nova senha</a>` (o padrão `{{ .ConfirmationURL }}` não chega na página certa). *Site URL* precisa ser o domínio da web. **Sem SMTP próprio o e-mail não chega aos membros** (o SMTP padrão só envia à equipe da organização): configure o SMTP antes de anunciar a recuperação. Teste com uma conta de teste: pedir no app, abrir o link no celular, trocar a senha, entrar com a nova.
- [ ] **E-mail**: decidir entre manter *Confirm email* desligado (o link do convite já prova a posse) ou configurar um SMTP próprio. O SMTP padrão do Supabase tem limite baixo e não serve para uso real.

## 3. Vercel

- [ ] Variáveis de ambiente de **Production**: somente `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` do projeto **de produção**. A chave `service_role` não é usada pelo app e **não** deve ser cadastrada.
- [ ] Conferir que **não existe** `PREVIEW_UI` em nenhum ambiente (ele liga rotas de prévia com dados fictícios).
- [ ] Domínio: definir o domínio final e atualizar Site URL/Redirect URLs do Supabase. O cabeçalho HSTS já usa `includeSubDomains`; só deixe assim se **todos** os subdomínios do domínio escolhido tiverem HTTPS (se usar um subdomínio de um domínio compartilhado, rever).
- [ ] Alertas da Vercel por e-mail ligados (falha de deploy e erros).
- [ ] Após o deploy: abrir `/manifest.webmanifest` e `/sw.js` (devem abrir sem login) e `/feed` sem sessão (deve ir para `/entrar`).

## 4. Primeiro administrador

- [ ] No **SQL Editor** do projeto de produção, rodar uma vez `select private.criar_convite_inicial_admin('SEU_EMAIL', 'junior.leme');`.
- [ ] Abrir `https://<domínio>/convite/<token>`, criar a conta e **configurar o 2FA** na hora. O token não passa por chat nem fica salvo em arquivo.
- [ ] Entrar e conferir `/admin/denuncias`, `/admin/membros` e `/admin/auditoria` (exigem 2FA; não há E2E automatizado para essas telas).
- [ ] Guardar os códigos/segredo do 2FA em local seguro. Sem eles, perder o aparelho trava o único admin.

## 5. Verificação final com a conta real

- [ ] Gerar um convite para outra pessoa de confiança e passar pelo fluxo completo: cadastro, publicar com imagem, curtir, comentar, seguir, notificação, denunciar, **sair** e entrar de novo.
- [ ] No celular (Android/Chrome e iPhone/Safari): instalar o app (Android: botão em Preferências ou menu do Chrome; iPhone: Compartilhar, depois "Adicionar à Tela de Início"), abrir o feed, ligar o modo avião e abrir de novo: deve aparecer o último feed salvo, só texto, com o aviso de offline.
- [ ] Sair do app e conferir que o feed salvo some do aparelho.
- [ ] Apagar essa conta de teste pelo admin (e conferir que os arquivos dela saíram do Storage).

## 6. Decisões e rotinas que ainda dependem de você

- [ ] **Termos de uso e política de privacidade**: revisão final (LGPD) antes do primeiro convite real.
- [ ] **Retenção de denúncias resolvidas**: definir prazo (hoje ficam sem prazo).
- [ ] **Backups**: no Pro há backup diário; testar uma restauração em projeto separado ao menos uma vez.
- [ ] **Termos de uso e aviso de privacidade**: incluir os Instants (foto feita na hora, vista uma vez, some em 24 h) e que um Instant **denunciado** fica guardado até 30 dias para análise do administrador, com cada leitura registrada na auditoria. Avisar que **não dá para impedir captura de tela** na versão web.
- [ ] **Arquivos órfãos no Storage do balde `posts`**: não há rotina de limpeza (o balde `instants` tem). Com poucos membros basta conferir de tempos em tempos; automatizar se o grupo crescer.
- [ ] **Acompanhar custos** (armazenamento de imagens e banda) no painel do Supabase e da Vercel nas primeiras semanas.

## 7. Depois do lançamento

- [ ] Revisar o painel de advisors do Supabase uma vez por mês.
- [ ] `npm audit` e atualização de dependências antes de cada fatia nova.

## Enquanto o Supabase Pro estiver adiado (decisão do dono em 15/12/2026)

O projeto atual (produção) está no plano gratuito. Enquanto for assim, **não convide membros reais** que dependam do que postarem: não há backup automático e o projeto pausa após 1 semana sem atividade. Se convidar mesmo assim, aceite e comunique que os dados podem ser perdidos.

- [ ] Ficar de olho no e-mail do Supabase: ele avisa cerca de 1 semana antes de pausar. Depois de pausado, há 90 dias para restaurar pelo painel.
- [ ] Configurar o backup semanal automático (`.github/workflows/backup-banco.yml`, passo a passo em `docs/BACKUP.md`: chave age, usuário de leitura e dois segredos no GitHub). Ele **não cobre** os arquivos do Storage (fotos).
- [ ] Sem o Pro, a proteção contra senha vazada fica desligada (já listado nos advisors). Mitigação atual: senha de no mínimo 8 caracteres e 2FA opcional; recomende o 2FA aos membros.
- [ ] Ao assinar o Pro, siga a lista acima desta seção (projeto de produção, migrations, função de limpeza, URL no Vault).
