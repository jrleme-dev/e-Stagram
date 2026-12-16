# E2E (Playwright)

Roda contra um servidor local já em execução e o **Supabase dev real**. Não roda na CI ainda (precisa de acesso ao banco).

1. `npm run build && PREVIEW_UI= npx next start -p 3100` (com `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` no ambiente).
2. Crie um convite de teste de uso único no banco dev (e-mail `e2e.teste@mailinator.com`, @usuario reservado `e2e.usuario`), com um token aleatório de que você guarda o texto e grava só o SHA-256 em `convite.token_hash`.
3. `E2E_TOKEN=<token> E2E_EMAIL=e2e.teste@mailinator.com E2E_USUARIO=e2e.usuario npm run test:e2e` (use `E2E_CHANNEL=chrome` para o Chrome instalado).
4. Limpe: apague o usuário em `auth.users` e a linha em `convite`. (`log_auditoria` é imutável e guarda só ids e ações, sem dado pessoal.)

O teste não usa o admin nem o 2FA (validados à mão). Nunca use o token do primeiro admin aqui.

## Dados de teste do feed (fatia 3)

O teste do feed espera 25 posts de outra pessoa com texto `E2E seed 01` a `E2E seed 25` (criados direto no SQL do banco dev, com `criado_em` crescente). Depois do teste, apague: `delete from public.post where texto like 'E2E seed %'`.

## Governança (fatia 5)

O teste "denunciar" usa os mesmos posts `E2E seed NN` e cria 2 denúncias (post 24 e perfil do admin). Depois: `delete from public.denuncia; delete from public.post where texto like 'E2E seed %'; delete from public.convite where usuario_reservado = 'e2e.usuario';`.
O teste "excluir minha conta" só roda com `E2E_EXCLUIR=1`, apaga a conta de teste e deve ser o último (depois dele, `E2E_JA_CADASTRADO` não serve mais).

## PWA e offline (fatia 6)

Os testes "pwa e offline" usam o Chrome de verdade (`E2E_CHANNEL=chrome`): conferem manifest, ícones e `/sw.js` públicos, instalabilidade (o aviso `in-incognito` do Playwright é ignorado), que o Cache Storage só tem estáticos e `/offline`, o feed salvo offline (só texto, sem erro de console), o bloqueio de escrita e a limpeza ao sair. O axe também cobre `/offline`.
O teste de notificações só roda com `E2E_NOTIFICACOES=1` e exige 2 notificações não lidas criadas antes por SQL (admin seguindo e comentando); sem isso, não ligue a variável.
Limpeza no fim (peça a confirmação ao dono, são `delete`): `delete from public.curtida where post_id in (select id from public.post where texto like 'E2E seed %'); delete from public.denuncia; delete from public.post where texto like 'E2E seed %'; delete from public.convite where usuario_reservado like 'e2e%';`.

## Configurações (fatia 8)

`e2e/configuracoes.spec.ts` só roda com `E2E_CONFIG=1` (mais `E2E_EMAIL` e `E2E_SENHA`). Edita perfil, troca e remove a foto (bucket `avatares`, fica vazio no fim) e confere a rota `/avatar/<usuario>` e o axe. Ligar o 2FA de verdade (QR + código) é manual: o teste só vai até o início do fluxo.

## Instants (fatia 7)

`e2e/instants.spec.ts` só roda com `E2E_INSTANTS=1` (mais `E2E_EMAIL`, `E2E_SENHA` e `E2E_CHANNEL=chrome`). Usa a câmera falsa do Chrome (`--use-fake-device-for-media-stream`).
Antes: a conta de teste e o admin precisam se seguir (seguidores mútuos), por SQL: `insert into public.seguidor (seguidor_id, seguido_id) values (<teste>, <admin>), (<admin>, <teste>);`.
O teste "abrir" só roda com `E2E_INSTANTS_ABRIR=1`: primeiro rode os 3 primeiros testes (eles enviam um Instant), depois inclua a conta de teste como destinatária desse Instant por SQL (`insert into public.instant_destinatario (instant_id, destinatario_id) select id, autor_id from public.instant where autor_id = <teste> and desfeito_em is null`) e rode de novo com a variável ligada. O banco não proíbe o autor ser destinatário; é só o jeito de testar a abertura com uma conta.
Limpeza (confirmação do dono): `delete from public.instant where autor_id = <teste>; delete from public.seguidor where seguidor_id in (<teste>) or seguido_id in (<teste>);` e os arquivos do balde `instants` expiram pela limpeza (ou são removidos pela API).

Silenciar (Instants): o teste "silenciados" só roda com `E2E_INSTANTS_SILENCIADO=1`, depois de semear por SQL que a conta de teste silenciou o admin: `insert into public.instant_silenciado (quem_id, silenciado_id) values (<teste>, <admin>);`. Limpeza: `delete from public.instant_silenciado;`.

`e2e/push.spec.ts` só roda com `E2E_PUSH=1` (mais `E2E_EMAIL`, `E2E_SENHA` e `E2E_CHANNEL=chrome`). O Chrome do ambiente de teste não alcança o serviço de push real, então o teste troca `PushManager.subscribe` por uma assinatura falsa (chaves P-256 válidas, endpoint do FCM inexistente). O teste "deixa uma assinatura falsa" só roda com `E2E_PUSH_DEIXAR=1`: depois dele, insira uma notificação para a conta de teste (`insert into public.notificacao (destinatario_id, tipo, ator_id) ...`) e confira em `net._http_response` a resposta `{"enviados":0,"falhas":0,"removidos":1}` (o serviço rejeita o endpoint falso e a assinatura é removida).
