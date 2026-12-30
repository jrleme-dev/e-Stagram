# Registro de segurança

Itens conhecidos e pendentes. Formato: severidade, onde, impacto, o que falta, ticket responsável.

## Abertos

- ~~**Média, CSP ausente**~~ **Resolvido no ticket 02** (CSP com nonce no proxy; ver "Verificado na fatia 2 (web)").
- **Baixa, `Strict-Transport-Security` com `includeSubDomains`** antes de existir domínio próprio. Revisar quando o domínio for definido; não usar `preload` sem decisão do dono. Ticket 06.
- **Baixa, busca de pessoas via `GET ?q=`** (`AppShell`, placeholder). O termo de busca vai na URL (logs, histórico, `Referer` atenuado por `strict-origin-when-cross-origin`). Decidir na fatia 4 entre busca só no cliente/POST ou aceitar. Ticket 04.
- **Informativa, rotas de prévia** (`src/app/(preview)`). Só existem em `next dev` ou com `PREVIEW_UI=1`. Garantir que a Vercel (Production e Preview) **não** defina `PREVIEW_UI`. Ticket 02 (remover as rotas quando o fluxo real existir).
- **Informativa, projeto Supabase sem tabelas** (dev). A chave publicável é pública por desenho; quem protege os dados é o RLS. Nenhuma tabela deve existir sem RLS e teste (regra do `CLAUDE.md`). Tickets 02 a 05.
- **Pendente de decisão (spec UI/UX, seção 14)**: política de cache privado de feed/mídia offline e TTL, cache isolado por conta. Ticket 06.

- **Informativa, advisors do Supabase (WARN) para funções RPC** (`pre_cadastro`, `criar_convite`, `revogar_convite`, `reemitir_convite`, `listar_convites`, `atualizar_perfil`, `aceitar_documento`). São `security definer` de propósito (as tabelas não têm grant para anon/authenticated). Mitigação: cada função valida o chamador por dentro (`eh_admin()` com `aal2` ou `membro_ativo()`), `pre_cadastro` só revela algo a quem tem token válido, e os testes cobrem anônimo, membro, suspenso e admin com e sem 2FA.
- **Média, e-mail do convite sem SMTP**: o convite é entregue por link copiado pelo admin. Enquanto não houver SMTP, "Confirm email" fica desligado e a posse do link é a prova. Reavaliar ao ligar SMTP.
- **Baixa, token de convite na URL** (`/convite/<token>`): aparece em histórico do navegador e logs de acesso da Vercel. Mitigação: 256 bits, uso único, 7 dias, `Referrer-Policy: no-referrer` nessa rota e página sem recursos de terceiros.

## Verificado na fatia 2 (web: proxy e CSP)

- CSP com nonce por requisição e `strict-dynamic` (sem `unsafe-inline` em script), montada em `src/lib/csp.ts` e aplicada no `src/proxy.ts`. Medido no Chrome: 0 violações em 6 rotas, hidratação e navegação ok.
- Decisão: **removido `cacheComponents`/`partialPrefetching`** do app. O guia do Next diz que nonce é incompatível com PPR/shell estático, e como todo o app é autenticado nada se perde de relevante. Todas as rotas são dinâmicas. SRI + hash foi testado e descartado: os scripts inline do fluxo RSC do Next são bloqueados sem `unsafe-inline`.
- `style-src-attr 'unsafe-inline'` (atributo `style` do React em avatar/skeleton): risco baixo, não executa script.
- Sessão: só cliente de servidor (`@supabase/ssr`), cookies `HttpOnly`, `Secure` em produção, `SameSite=Lax`. Não há cliente do Supabase no navegador, então o JS da página nunca lê o token. O proxy valida o JWT por `getClaims()` e falha fechado.
- Guarda otimista no proxy (sem sessão -> `/entrar`); a barreira real continua sendo RLS. `destinoSeguro()` contra open redirect, com testes.
- `Cache-Control: private, no-store` nas respostas do proxy; `Referrer-Policy: no-referrer` em `/convite/*`.
- Rotas de prévia só com `PREVIEW_UI=1` (confirmado: sem a variável, `/feed` e `/catalogo` redirecionam para `/entrar`). **Conferir na Vercel que `PREVIEW_UI` não existe.**

## Achado pelo E2E (15/12/2026), corrigido

- **Baixa, token do convite persistia em `auth.users.raw_user_meta_data` (e no JWT `user_metadata`)**. O GoTrue regrava os metadados logo após o insert, desfazendo a limpeza do gatilho BEFORE INSERT. O token já estava consumido (uso único), então não dava acesso, mas contrariava a regra de não guardar o token. Correção: gatilho BEFORE UPDATE `cadastro_limpar_metadados` (migration `acesso_higiene_metadados`) + limpeza dos registros existentes + teste de regressão em `acesso.test.sql`. Confirmado com o GoTrue real: metadados sem `convite`/`convite_id`.
- Lição: testes SQL que inserem direto em `auth.users` não reproduzem o que o GoTrue faz; fluxos de Auth precisam de E2E contra o serviço real.
- E2E (`apps/web/e2e`): convite inválido neutro, redirecionamento validado, validações de cadastro, @usuario reservado, cookies `HttpOnly` e `SameSite=Lax`, nada de token em localStorage/sessionStorage, membro bloqueado em `/admin/convites`, convite usado não reabre, erro de login genérico, sair encerra a sessão. 5/5.

## Verificado na fatia 2 (banco)

- Gatilho em `auth.users` barra cadastro sem convite válido (token errado, e-mail diferente, expirado, revogado, já usado, sem consentimento); token nunca fica gravado em `auth.users`; só o hash fica em `convite`.
- RLS: anônimo não lê nada além de `documento_legal`; membro não toca em `convite`, não escreve em `perfil` nem em `log_auditoria`; suspenso some do diretório e perde acesso; admin sem `aal2` não executa funções de admin nem lê auditoria.
- `log_auditoria` imutável (update, delete e truncate bloqueados) e sem dados pessoais.
- Bug achado pelos testes e corrigido: comparação de e-mail no gatilho era sensível a maiúsculas (efeito do `search_path` vazio com `citext`). Regra: em funções com `search_path = ''`, normalizar com `lower()` em vez de confiar em operadores de `citext`.
- Testes: `supabase/tests/acesso.test.sql` (rodado no dev em transação revertida: TESTES_OK). Ainda não roda na CI (precisa de banco; ver ticket 02).

## Verificado na fatia 1

- Sem `service_role`, senhas ou tokens no repositório; `.env.example` só com URL e chave publicável.
- Cabeçalhos: `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options: DENY`, `Permissions-Policy`, `Strict-Transport-Security`, `Cross-Origin-Opener-Policy`; `X-Powered-By` removido.
- Fonte Inter servida localmente (sem requisição a terceiros).
- `npm audit --omit=dev`: 0 vulnerabilidades. Workflow com permissões mínimas (`contents: read`). Dependência interna resolvida por workspace (symlink), não pelo registro.
- Conteúdo de usuário renderizado como texto; links longos com quebra; nenhum HTML de usuário.

## Verificado na fatia 3 (banco: posts, imagens, seguidores, Storage)

Checklist: 1 (RLS/funções), 3 (entrada), 4 (mídia), 5 (abuso), 8 (LGPD, parcial), 9 (não se aplica nesta etapa).

- Tabelas `post`, `post_imagem`, `seguidor` com RLS; só `select` para o membro ativo, nenhuma escrita direta (insert/update/delete dão `permission denied`). Escrita só por RPC `security definer` (`publicar_post`, `editar_post`, `remover_post`, `seguir`, `deixar_de_seguir`), todas com `search_path = ''`, `execute` revogado de public/anon e validando o chamador dentro.
- IDOR: editar ou remover post alheio devolve o mesmo erro de post inexistente (`post_nao_encontrado`); seguir perfil suspenso/inexistente também não distingue.
- Suspenso: não lê posts, não publica, não segue; posts de autor suspenso somem do feed. Removido (exclusão lógica) some para todos, linha preservada para auditoria.
- Entrada validada no banco: texto até 280 pontos de código Unicode (emoji conta 1), sem caracteres de controle, normalização de quebra de linha; alt até 200; no máximo 4 imagens; dimensões 1–1600.
- Mídia: bucket `posts` privado, 5 MB, só `image/webp` e `image/jpeg`; caminho `<uid>/<post_id>/<n>.(webp|jpg)` exigido e conferido contra o objeto existente (tamanho 1–5 MB); anexar arquivo de outro membro é recusado. Leitura de Storage só de imagem de post visível, ou do próprio arquivo ainda sem post (necessário para o autor limpar um envio que falhou). Apagar só o próprio arquivo ainda sem post.
- Abuso: 30 posts/hora por autor (trava consultiva por autor, sem corrida); 120 envios/hora por membro no Storage; feed paginado por cursor com limite máximo de 50 e índices; `posts_novos` limitado a 99.
- Bug achado pelos testes e corrigido: a política de insert em `storage.objects` consultava a própria tabela (recursão infinita de RLS). Agora usa `private.cota_envio_posts_ok()` (`security definer`). Depois, o teste de limpeza mostrou que DELETE exige também a política de SELECT (migration `posts_storage_select_dono`).
- Testes: `supabase/tests/posts.test.sql` no dev em transação revertida: TESTES_OK. DEV ficou limpo (0 posts, 0 objetos, 1 usuário).
- Advisors (segurança): só os já conhecidos e intencionais (RPCs `security definer` executáveis por quem deve; cada uma valida o chamador) e proteção de senha vazada (recurso Pro). Performance: só índices ainda sem uso (tabelas vazias).

### Pendências desta fatia (a tratar nas próximas)

- **Média, arquivos órfãos no Storage**: envio que falha entre o upload e `publicar_post` deixa arquivo sem post (a aplicação tenta apagar, mas se o processo cair fica). Falta job de limpeza de objetos sem `post_imagem` com mais de 24 h. Impacto: custo de armazenamento, limitado pela cota de 120 envios/hora.
- **Baixa, URL assinada após remoção**: URL assinada já emitida continua válida até expirar (~1 h) mesmo se o post for removido. Manter TTL curto.
- **Baixa, limite de seguir/deixar de seguir**: sem teto de operações por hora (idempotente, sem custo relevante); avaliar na fatia 4 junto com curtidas.
- **LGPD**: ao excluir/anonimizar conta, apagar também os objetos do Storage (fatia 5).
- **Aplicação**: falta validar a assinatura real (magic bytes), remover EXIF e reencodar com `sharp` na Server Action do composer (fatia 3c). Até lá nenhuma imagem é aceita pela interface.

## Verificado na fatia 3b (feed autenticado)

Checklist: 1, 2 (sessão), 3, 4 (leitura de mídia), 5, 6.

- Área `(membro)`: `exigirMembro()` confirma perfil ativo e MFA no banco a cada requisição; `/` e `/feed` sem sessão vão para `/entrar`. Prévia deixou de cobrir `/feed` (rota real).
- Server Actions do feed (`carregarMais`, `contarNovos`, `lembrarAba`) são endpoints públicos: validam aba (lista fechada) e cursor (base64url, tamanho, formato de timestamp e UUID; testado contra JSON malformado e injeção) e deixam a RLS decidir; erro devolve só `{erro:true}`, sem detalhe interno.
- Cursor mantém o timestamp textual do banco (sem perder microssegundos: evita repetir ou pular post).
- Imagens: URLs assinadas geradas em lote com a sessão da própria pessoa (a política de leitura do Storage vale), TTL 1 h, `referrerPolicy=no-referrer`, `alt` e texto renderizados como texto (React escapa), CSP já permite só a origem do Supabase em `img-src`.
- Cookie `aba_feed`: `HttpOnly`, `SameSite=Lax`, `Secure` em produção, só aceita os dois valores.
- Entrada inválida em `?tab=` cai na aba lembrada (testado com `'<script>`).
- E2E (6/6) contra o Supabase dev: Geral por padrão, 20 por página, "Ver mais", ordem, Seguindo vazio, aba lembrada por cookie HttpOnly, 0 violações de CSP.
- Pendência baixa: as Server Actions de leitura/polling não têm limite de taxa próprio (custo limitado a 1 consulta por minuto por aba aberta e consultas paginadas com teto 50 e índice). Reavaliar com o uso real.

## Verificado na fatia 3c (publicar com imagens)

Checklist: 1, 3, 4, 5, 6, 7.

- Imagem: o navegador só reduz (economia de banda, Vercel ~4,5 MB). O servidor **não confia nele**: `processarImagem` (sharp/libvips) decide o formato pelo conteúdo, aceita só JPEG/PNG/WebP estáticos, recusa SVG, GIF, TIFF, HEIC, animados, arquivo truncado e disfarçado, limita a 2 MB de entrada e 40 Mpx (bomba de descompressão), aplica a rotação, redimensiona para no máximo 1600 px e reencoda em WebP, **descartando todos os metadados (EXIF/GPS)**. 5 testes unitários, mais E2E que baixa o arquivo guardado e confirma WebP, ≤1600 px e sem a marca de EXIF injetada.
- Nome de arquivo no Storage gerado no servidor (`<uid>/<post_id>/<n>.webp`); o nome enviado pelo cliente nunca é usado (sem path traversal). O banco ainda confere o caminho, o tamanho e o dono.
- Texto e alt: validados no servidor (280 e 200 pontos de código, sem caracteres de controle, no máximo 4 imagens) e de novo no banco, que é a barreira final. Renderizados como texto.
- Falha no meio do caminho: arquivos já enviados são removidos; reenvio do mesmo formulário (id) não duplica o post; após erro o próximo envio usa outro id.
- Mensagens de erro amigáveis sem detalhe interno (SQL, caminho, stack).
- Server Actions: `bodySizeLimit` global de 4 MB (`experimental.serverActions`), abaixo do teto da Vercel. Efeito colateral: ações sem sessão (ex.: login) também aceitam corpo até 4 MB. Risco baixo (a Vercel já limita), registrado.
- Dependências: `sharp` (e `axe-core` só em dev) adicionados; `npm audit` 0 vulnerabilidades.
- Acessibilidade (axe, WCAG 2.2 AA, celular e desktop) agora faz parte do E2E para `/feed` e `/publicar`. Achou e corrigi um campo de arquivo sem rótulo.
- E2E: 9/9 no Supabase dev (cadastro, sessão, feed, publicar, axe). Dados de teste removidos do DEV.
- Limitação conhecida: remover objetos de teste por SQL apaga só o registro em `storage.objects`; o arquivo físico no bucket de DEV pode ficar (poucos KB). Em produção a limpeza deve usar a API do Storage.

## Verificado na fatia 3d (perfil, seguir, detalhe, editar, excluir)

Checklist: 1 (IDOR), 2, 3, 6, 8.

- Parâmetros de URL validados antes de consultar: `@usuario` pelo mesmo formato do banco, `id` do post por UUID. Entradas como `x'--`, `<script>`, inexistente, UUID zerado e texto livre caem na mesma tela neutra "Página não encontrada" (não distingue inexistente, removido, suspenso ou sem permissão).
- Perfil lê só colunas públicas (`nome`, `usuario`, `bio`, `cargo`, `setor`); e-mail nunca é selecionado (fica em `auth.users`, visível só ao admin). A RLS esconde perfis suspensos/desativados.
- Editar/excluir: o botão aparece só para o autor, mas quem decide é o banco (dono, janela de 30 min, texto válido); post alheio devolve o mesmo erro de "não existe" (testado em SQL). As Server Actions validam formato (UUID, tipo, tamanho) e traduzem erros sem detalhe interno.
- Seguir: RPC com `security definer` e dono derivado de `auth.uid()` (o cliente nunca envia "quem segue"); estado da tela só muda após a resposta do servidor.
- Contagens de seguidores calculadas no servidor por `count` com RLS (membro ativo).
- Resposta com esqueleto de carregamento (streaming) devolve 200 mesmo para "não encontrado"; irrelevante aqui (área privada, `noindex`, sem cache), anotado.
- A suíte E2E agora limpa o que cria e pode ser repetida; dados de teste do DEV são removidos ao final.

## Verificado na fatia 4 (curtidas, comentários, notificações, diretório, seguidores)

Checklist: 1 (RLS, IDOR, vazamento por contador), 3, 5, 6, 8, 9 (n/a: sem ação administrativa nova).

- **Tabelas novas** (`curtida`, `comentario`, `notificacao`, `private.limite_uso`) com RLS ligada, só `select` concedido, escrita exclusivamente por RPC `security definer` (`set search_path = ''`, `execute` só para `authenticated`, chamador validado dentro da função: membro ativo). Testes SQL (`supabase/tests/interacoes.test.sql`, ~200 verificações, transação revertida) cobrem anônimo, membro, suspenso, IDOR (comentário e curtida em post alheio/removido/inexistente devolvem o mesmo erro), RLS própria de notificações e privacidade de quem curtiu.
- **Quem curtiu não é exposto**: `curtida_select` só deixa cada pessoa ler as próprias linhas; o contador (`curtidas_total`) é mantido por trigger, nunca pelo cliente (`update` em `post` negado). Notificação agrupada mostra só o último autor e a quantidade.
- **Limites no banco**, por janela fixa de 1 min (`private.consumir_limite`): comentar 10, curtir/descurtir 60, seguir/deixar 30. Notificação de seguidor: no máximo 1 por par a cada 24 h (laço seguir/deixar não spamma). Notificação de comentário: no máximo 1 **não lida** por par (autor do comentário, post) (corrigido na própria fatia: sem isso, 10/min inflavam sem teto as notificações da vítima).
- **Entrada**: comentário normalizado e validado no banco (1 a 500 pontos de código, sem caracteres de controle), de novo no servidor (formato dos ids, tamanho) e só renderizado como texto (E2E confirma que `<b>` e `<img onerror>` aparecem como texto, sem executar). Busca de pessoas: curingas `%`, `_` e `\` escapados, texto cortado em 40, só nome e @usuário (e-mail nunca é consultado nem devolvido; E2E busca pelo e-mail e não acha). Cursores opacos validados (testados contra JSON malformado e injeção).
- **Idempotência**: comentário usa id gerado no cliente; reenvio por rede lenta não duplica (23505 tratado como sucesso). Curtir/descurtir idempotentes.
- **Disponibilidade**: listas paginadas por cursor `(criado_em, id)` com índices e teto de 50; contador de não lidas com teto 99; retenção de 90 dias aplicada em `marcar_notificacoes_lidas`; `limite_uso` só guarda a linha da própria pessoa por ação e é limpa de forma oportunista.
- **Desvio do ticket (Realtime)**: o cliente não tem Supabase no navegador (sessão só em cookie HttpOnly), então não há Realtime. O sino e o "Ver N novos posts" usam consulta de um número a cada 60 s, só com a aba visível. Decisão mantida: menor superfície (nenhum token no navegador).
- **Consistência sob concorrência**: contadores atualizados com `n = n ± 1` em um `update` (trava de linha), então corridas não perdem contagem. Um teste SQL em uma transação não prova concorrência; fica a ser validado em carga se o grupo crescer.
- **LGPD**: notificação guarda só ids, tipo e trecho exibido no momento (lido do post/comentário vivo, nunca copiado). Exclusão de conta (fatia 5) deve apagar curtidas, comentários e notificações do titular (FKs com `on delete cascade` já cobrem; conferir no ticket 05).
- Advisors após as migrations: só os WARN/INFO já conhecidos (RPCs `security definer` intencionais, `convite` e `limite_uso` com RLS sem política, proteção de senha vazada só no plano Pro).
- E2E (14 casos) contra o DEV, incluindo curtir/comentar/excluir, diretório, listas de seguidores, notificações e axe (WCAG 2.2 AA, celular e desktop) em feed, publicar, perfil, detalhe, pessoas, notificações e seguidores.
- **Pendências (baixas)**: (a) as Server Actions de leitura (`carregarMais*`, `naoLidas`) não têm limite de taxa próprio; o custo é uma consulta paginada por clique/minuto. (b) Comentário e curtida não têm "denunciar" ainda (fatia 5). (c) Janela fixa de 1 min permite rajada de até 2x o limite na virada do minuto; aceitável para o porte do grupo.

## Verificado na fatia 5 (governança: denúncias, moderação, suspensão, exclusão, auditoria)

Checklist: 1, 2, 3, 4, 5, 8, 9 (6 e 7 sem mudança de configuração; `npm audit` 0).

- **Tabela nova** `denuncia` com RLS: só o admin com 2FA (`aal2`) lê; o membro não lê nem as próprias denúncias; sem `insert`/`update`/`delete` concedidos. Escrita só por RPC `security definer` (`set search_path = ''`, `execute` revogado de `public`/`anon`, liberado a `authenticated`; chamador validado dentro de cada função). Helpers em `private` com `execute` revogado explicitamente.
- **Testes SQL** (`supabase/tests/governanca.test.sql`, ~120 verificações, transação revertida): anônimo, membro, membro suspenso, admin sem 2FA (`aal1`) e admin com 2FA; IDOR (denunciar conteúdo inexistente, removido ou de pessoa suspensa devolve o mesmo erro); toda função `admin_*` negada a quem não é admin com 2FA; admin não age sobre admin nem sobre si mesmo; estados inválidos recusados; **toda ação administrativa gera uma linha em `log_auditoria`** (as 9 ações conferidas), sem e-mail em `detalhes`; log imutável (update/delete bloqueados até para quem o escreveu).
- **Suspensão/desativação**: `banned_until` = agora + 100 anos (em vez de `infinity`, que alguns clientes não leem) e `delete` de `auth.sessions` e `auth.refresh_tokens`; o app ainda reconfere o status em cada requisição (`exigirMembro`). Conteúdo some por RLS (autor precisa estar ativo) e volta na reativação. Teste cria uma sessão e prova que ela é revogada.
- **Anonimizar** (só conta desativada): nome, @usuário, bio, cargo, setor, foto, e-mail do login e do convite, telefone, metadados, senha, identidades e fatores de 2FA; apaga seguidores e notificações. Por decisão do dono, posts e comentários **continuam ocultos** (para sumirem de vez, o admin usa "apagar"). Anonimizada não reativa.
- **Apagar membro / excluir minha conta** (imediata, confirmada com a senha): o banco não apaga o arquivo físico do Storage, então o servidor remove os arquivos **pela API** e só depois chama a RPC final, que **recusa** (`arquivos_pendentes`) enquanto houver arquivo: garante que não sobra arquivo órfão. Para o admin, o banco só lista arquivos de conta **desativada** (`estado_invalido` caso contrário), então um erro no app não apaga arquivos de membro ativo. Para o titular, a RLS do Storage só libera apagar imagem já publicada depois de `iniciar_exclusao_conta`. Admin não pode ser apagado nem se excluir por aqui. Restos: só a linha de auditoria (ator nulo, sem dado pessoal) e denúncias feitas por quem saiu (sem vínculo).
- **Senha da exclusão** conferida num cliente Supabase efêmero (sem cookies, sem persistência), e a sessão criada por essa conferência é encerrada na hora; a sessão real não é tocada. Exige 2FA concluído quando existe fator verificado (`mfa_ok_titular`, testado em `aal1` e `aal2`).
- **Abuso**: 10 denúncias por hora por pessoa (bucket `denunciar`), denúncia repetida do mesmo alvo é idempotente (índice único parcial entre abertas), detalhe até 300 pontos de código sem caracteres de controle, motivo do admin de 3 a 300. Fila e listas paginadas por cursor (teto 50) com índices.
- **Entrada/saída**: Server Actions validam UUID, enums e tamanhos antes do RPC e traduzem erros do banco em frases fixas; trecho de conteúdo na fila é texto (React escapa; E2E envia `<b>` no detalhe). E-mail só aparece em `/admin/membros` (admin com 2FA) e nunca em log.
- **E2E**: denunciar post (com repetição) e perfil, contador de 300, axe WCAG 2.2 AA com o diálogo aberto e nas telas novas, membro redirecionado fora de `/admin/*`, e **exclusão de conta ponta a ponta** (senha errada, confirmação, exclusão e login impossível depois). Não há E2E das telas de admin porque exigem 2FA (cobertas pelos testes SQL; conferir à mão no Vercel).
- Advisors após as migrations: só os WARN/INFO já conhecidos (RPCs `security definer` intencionais, `convite`/`limite_uso` sem política, proteção de senha vazada só no plano Pro).
- **Pendências (baixas)**: (a) se a exclusão for abandonada no meio, `exclusao_solicitada_em` fica marcado (inofensivo; a conta continua ativa e o titular pode tentar de novo). (b) A conferência de senha da exclusão depende do limite de tentativas do Supabase Auth, sem limite próprio. (c) Denúncias resolvidas não têm prazo de retenção definido (decidir com o dono e a política de privacidade). (d) A página de auditoria mostra ids abreviados do alvo; sem busca. (e) Telas de admin em celular não passaram por axe (precisariam de sessão de admin com 2FA). (f) Sem notificação ao admin de denúncia nova (fora da v1: sem push); ele vê a fila ao abrir o painel.

## Verificado na fatia 6 (PWA, offline, acabamento)

Checklist: 3, 4 (sem mudança), 6, 7, 8 (1, 2, 5 e 9 sem mudança: nenhuma tabela, função ou ação administrativa nova; **nada foi aplicado no banco nesta fatia**).

- **Service worker (`public/sw.js`) nunca guarda resposta autenticada.** Só entram no cache arquivos públicos de `/_next/static/` e `/icons/` e a página pública `/offline` (buscada com `credentials: "omit"`, ignorada se vier redirecionada ou com erro). Navegação vai sempre à rede primeiro; se falhar, devolve `/offline`. Requisições que não são GET, de outra origem, RSC, dados e imagens assinadas passam direto, sem cache. Caches versionados (`estagram-*-v1`) e os antigos são apagados na ativação. Registrado só em produção. E2E abre o Cache Storage depois de navegar logado e **reprova se houver qualquer caminho fora de `/offline`, `/_next/static/*` e `/icons/*`**.
- **Último feed offline = só texto, por conta, 24 h** (decisão do dono). O `localStorage` guarda, em uma chave, no máximo 20 posts (autor, texto, data, contagens e **número** de imagens), **sem URL de imagem (as assinadas expiram e dariam acesso)**, sem token, sem e-mail, sem `meu`/`podeEditar`. Uma conta por aparelho (salvar para outra substitui tudo). Apagado ao abrir `/entrar` (sair, sessão expirada, conta suspensa ou excluída). A leitura valida formato, tamanhos, tipos e data (rejeita lixo, formato errado e data no futuro) e o conteúdo só é renderizado como texto pelo React. E2E confere que o valor guardado não contém `http`, `token`, `supabase` nem `sb-`.
- **Rotas públicas novas**: `/offline`, `/manifest.webmanifest`, `/sw.js`, nenhuma com dado de conta (a página lê o aparelho, no navegador). Entrada exata em `PUBLICAS_EXATAS`; teste unitário garante que `/offline/x` e `/feed` não viram públicas e que `destinoSeguro` continua recusando destinos externos. `/feed` sem sessão continua redirecionando (E2E).
- **Escrita bloqueada offline** (curtir, seguir, publicar, comentar) só por conforto de interface; **a decisão continua no banco**. Nenhuma fila de ações (evita reenvio fora de hora e ação em nome de sessão já revogada).
- **Erros sem vazamento**: as telas de erro (`error.tsx` raiz, membro e admin) mostram texto fixo, nunca a mensagem nem o `digest`. Há 404 global em português.
- **CSP**: `worker-src 'self'` e `manifest-src 'self'` já estavam restritos; o E2E offline não registra nenhum erro de console (CSP ou hidratação). Lighthouse (acessibilidade e boas práticas) 100 em `/feed`, `/configuracoes` e `/offline`; axe (WCAG 2.2 AA) sem violações em todas as telas autenticadas e em `/offline`, celular e desktop.
- **Instalabilidade**: Chrome sem erro de manifesto, ícone ou service worker (o único aviso do Playwright, `in-incognito`, vem do contexto de teste). O Lighthouse atual não tem mais a categoria PWA; a verificação é feita pelo próprio Chrome (`Page.getInstallabilityErrors`) no E2E.
- **Dependências**: `npm audit` sem vulnerabilidades. Nenhuma dependência nova: o script de ícones (`scripts/gerar-icones.mjs`) reaproveita o `sharp` que já processa as imagens enviadas; os ícones gerados ficam versionados.
- **Riscos residuais (baixos, aceitos)**:
  1. Quem teve a conta suspensa ou a sessão revogada pode ainda **ler o feed salvo por até 24 h** naquele aparelho, se não passar por `/entrar` (o servidor não consegue limpar o `localStorage` de outro aparelho). Mitigação: só texto, 20 posts, 24 h, uma conta por aparelho.
  2. O `localStorage` é legível por qualquer script na mesma origem (XSS). Não guarda token nem e-mail, e a CSP com nonce e a ausência de HTML bruto reduzem o risco; mesmo assim, quem executar script já teria a sessão da página aberta.
  3. Aparelho compartilhado em que a pessoa fecha o navegador sem sair: o feed salvo fica até 24 h. Considerar um texto de ajuda nas Preferências lembrando de usar "Sair" em aparelho compartilhado.
  4. Dados de outros membros (nome, @usuário, texto) ficam no aparelho do leitor; é o mínimo para a função e consta a descrever na política de privacidade (revisão do dono).

## Verificado na fatia 7 (Instants: foto feita na hora, visualização única)

Checklist: 1 a 9 (todos). `npm audit` 0.

- **Tabelas novas** `instant` e `instant_destinatario`: RLS ligada **sem nenhuma política** e todos os privilégios revogados de `anon` e `authenticated`; o cliente só chega aos dados por funções `security definer` (`set search_path = ''`, `execute` revogado de `public`/`anon`, chamador validado dentro de cada função). Ids de Instant e de destinatário são UUID; nenhuma função devolve dado de Instant que não seja do chamador.
- **Visualização única imposta no banco**: `abrir_instant` é um `update ... where visto_em is null returning` atômico. Todo motivo de recusa (não é destinatário, já viu, expirou, desfeito, autor suspenso, id inexistente) devolve o **mesmo erro** (`instant_indisponivel`), então não há como descobrir se um id existe. E2E com **duas abas abrindo ao mesmo tempo**: só uma recebe a foto. A interface só abre ao apertar "Abrir" (nunca no GET, e os links têm `prefetch` desligado).
- **Storage** (balde `instants`, privado, só `image/jpeg`, 1 MiB): o autor só escreve na própria pasta, com nome `<autor>/<uuid>.jpg` (regex na política; `..`, subpastas e outras extensões testados e recusados), até 30 arquivos por hora (função `security definer`, para evitar a recursão de RLS da fatia 3). O destinatário só lê o objeto até 60 s depois de abrir; a URL assinada dura 30 s e é pedida só depois de `abrir_instant` ter dado certo. O admin só lê Instant **denunciado e retido**. O autor só apaga o próprio arquivo se o Instant foi desfeito/expirou e não está retido (ou se pediu exclusão de conta).
- **Mídia**: o servidor reencoda tudo (`sharp`): formato pela assinatura real (só JPEG, PNG e WebP estáticos; GIF, SVG e o resto são recusados), rotação aplicada e **EXIF/GPS removidos**, lado máximo 1280 px, teto de 1 MB, limite de pixels, entrada de até 2 MB. Nome do arquivo gerado no servidor. Testes de unidade cobrem EXIF, formatos recusados e tamanho. O servidor confere no banco que o arquivo existe e tem 1 byte a 1 MiB antes de criar o Instant.
- **Escalada de admin**: o admin só vê foto de Instant denunciado e dentro da retenção, com 2FA (`aal2`), e **cada leitura é gravada em `log_auditoria` antes** de a função devolver o caminho (`instant_visualizado_admin`); remover também é auditado. Testado: admin em `aal1`, membro e anônimo são negados.
- **Abuso**: 20 Instants por 24 h por autor (contado na própria tabela, com trava por autor contra requisições simultâneas), 200 destinatários no máximo, 6 envios por minuto, 30 aberturas por minuto, uma reação por Instant (só depois de abrir, só de uma lista fixa de 6). Notificação de Instant agrupada por remetente (no máximo 1 não lida por par). Denúncia: só destinatário que abriu, até 1 h depois de expirar.
- **Lista de destinatários congelada** no envio (seguidores mútuos naquele instante): quem passa a seguir depois não recebe, e quem deixa de seguir depois continua recebendo aquele Instant (é o que o dono aprovou; a visibilidade de cada Instant é decidida no envio).
- **Câmera**: `Permissions-Policy: camera=(self)` só em `/instants/novo` (E2E confere os dois cabeçalhos); microfone, geolocalização e o resto seguem negados. A CSP não mudou. Sem câmera ou sem permissão, a tela oferece o app de câmera do aparelho (`input capture`), que também serve a quem usa só teclado.
- **Cache**: respostas com `Cache-Control: private, no-store` (proxy), `prefetch` desligado, imagem baixada com `cache: "no-store"` e mostrada por `blob:` que é liberado ao sair; o service worker só guarda estáticos e `/offline` (já provado no E2E da fatia 6), então nenhum Instant entra em cache. O feed salvo offline não inclui Instants.
- **LGPD**: o autor não guarda arquivo; o arquivo e a linha somem pela limpeza (25 h depois do envio, 1 h de folga para denúncia; desfeito em 1 min). Retenção só por denúncia, **até 30 dias** e só para análise do admin; resolver a denúncia encerra a retenção. Exclusão de conta apaga os dois baldes (`listar_arquivos_membro` agora devolve balde e caminho) e as linhas por cascata. Notificação guarda só ids e o **código** da reação.
- **Limpeza automática**: `pg_cron` chama a cada 15 min a Edge Function `limpar-instants` (via `pg_net`). Ela tem `verify_jwt` desligado de propósito e se autentica com um **token gerado dentro do banco (Vault)**, conferido por `verificar_token_limpeza` (só `service_role`); nada disso passou por chat ou repositório. Sem token ou com token errado: 401 (testado); só aceita POST; a resposta traz só contagens. A URL fica no Vault por ambiente (`limpeza_instants_url`). Testado ponta a ponta no DEV: job dispara, função devolve 200 e as linhas são marcadas.
- Testes SQL (`supabase/tests/instants.test.sql`): rodaram em partes durante o desenvolvimento e, em 16/12/2026, **o arquivo inteiro rodou de uma vez e passou (`TESTES_OK`)**, já com o silenciar remetente aplicado.
- E2E (câmera falsa do Chrome): card no feed, cabeçalhos da câmera, enviar, desfazer, enviar de novo, legenda longa recusada, abrir com duas abas (só uma vê), reagir, página some depois de vista, notificação de reação com emoji; axe WCAG 2.2 AA sem violações nas três telas.
- **Riscos residuais e limites (avisar o dono)**:
  1. **Captura de tela não é bloqueável na web.** "Some depois de visto" não é garantia contra quem fotografa a tela. Na fase 2 (Android), usar `FLAG_SECURE`.
  2. "**Só pela câmera**" é regra de interface: o servidor não prova a origem da foto, e o app de câmera do aparelho é aceito como alternativa de acessibilidade.
  3. **Janela de 60 s**: depois de abrir, quem tem a URL assinada (30 s) ou o caminho pode baixar o arquivo até 60 s. Só vale para o próprio destinatário.
  4. **Termos de uso e aviso de privacidade** precisam citar os Instants e a retenção de **30 dias** das denunciadas (texto a rever pelo dono; ainda não alterado).
  5. "Silenciar remetente" é só proposta (precisa de aprovação do dono); hoje o recurso é denunciar ou deixar de seguir.
  6. Expiração por tempo (24 h) é coberta por teste SQL, não por E2E (exigiria esperar ou alterar dados).
  7. Instants desfeitos têm o arquivo apagado na hora pelo app e, se isso falhar, pela limpeza em até 15 min; arquivos de envios abandonados (sem Instant) saem na limpeza depois de 1 h.
  8. ~~(pré-existente, baixa) O balde `posts` não tinha limpeza de arquivos órfãos.~~ **Resolvido em 16/12/2026** (migration `posts_limpeza_orfaos`; ver o adendo no fim deste arquivo).
- Advisors depois das migrations: segurança só com os achados conhecidos e intencionais (RPCs `security definer` para `authenticated`, `instant` e `instant_destinatario` com RLS e sem política por desenho, `pre_cadastro`, proteção de senha vazada só no Pro); desempenho só avisos informativos de índices ainda sem uso.

### Adendo da fatia 7: silenciar remetente (aprovado pelo dono em 15/12/2026, opção "aparece como não visto")

- **Tabela** `instant_silenciado` (RLS ligada, sem política, privilégios revogados; só funções `security definer` com `search_path` vazio, `execute` só para `authenticated`). Coluna nova `instant_destinatario.silenciado`. Não dá para silenciar a si mesmo, quem não existe ou não está ativo (mesmo erro `perfil_invalido`); teto de 200 silenciados por pessoa e 30 ações por minuto; idempotente.
- **Sem vazamento do silêncio**: a linha de destinatário continua existindo, só marcada; o remetente vê a mesma contagem de destinatários e a pessoa silenciadora como "ainda não viu". Sem notificação ao remetente. Testado (SQL): a contagem do autor não muda, e a caixa, a abertura (`instant_indisponivel`), a notificação e a leitura do arquivo no Storage ficam fechadas para quem silenciou.
- **Escopo**: vale para Instants novos e para os pendentes ainda não vistos (e apaga a notificação não lida do remetente); "Voltar a receber" só afeta os próximos envios (o que já foi escondido continua escondido, sem reaparecer de surpresa). Não afeta posts, seguidores nem comentários.
- **Residual**: o remetente poderia deduzir o silêncio se perceber que a pessoa nunca abre nada dele (igual a quem simplesmente não abre). Não há bloqueio de perfil (fora da v1).
- Testes: `supabase/tests/instants_silenciar.test.sql` (TESTES_OK em transação revertida); E2E da lista "Silenciados" e do botão na caixa com axe sem violações.

## Verificado na fatia 8 (configurações: perfil, foto e 2FA opcional)

Checklist: (1) acesso, (2) autenticação, (3) entrada/saída, (4) mídia, (5) abuso, (6) config, (7) dependências, (8) LGPD, (9) auditoria.

- **Controle de acesso (1)**: nenhuma tabela nova. Balde `avatares` **privado**, só `image/webp`, 200 KB. Políticas do Storage: o dono só **escreve** em `<uid>/<uuid>.webp` (regex; `..`, subpasta, outra extensão e pasta alheia testados e recusados), só com `membro_ativo()` e até 10 arquivos por hora (função `security definer`, sem recursão de RLS); só **lê** a própria pasta ou a foto que um perfil **ativo** está usando agora (foto antiga e foto de perfil suspenso ficam ilegíveis para os outros; anônimo não lê nada); só **apaga** na própria pasta (IDOR testado: outro membro apaga 0 linhas). `definir_avatar` e `remover_avatar` são `security definer` com `search_path` vazio, validam o chamador, só `authenticated`, 10 ações por hora, e conferem que o arquivo existe na pasta do dono com 1 B a 200 KB. Membro comum continua sem `update` em `perfil` (testado). `avatares_para_limpar` só `service_role`.
- **Perfil (3)**: `atualizar_perfil` já existia e continua sendo a barreira (tamanhos, formato do @usuario, troca a cada 30 dias, `membro_ativo`). A ação do servidor valida de novo (pontos de código, caracteres de controle) e traduz os erros para frases fixas, sem mensagem interna. Nada de `dangerouslySetInnerHTML`.
- **Foto (4)**: processada no servidor com `sharp`: formato pela assinatura real (só JPEG, PNG e WebP estáticos; SVG, GIF e o resto recusados), rotação aplicada, **EXIF/GPS removidos**, recorte quadrado de 320 px, WebP ≤ 200 KB, entrada ≤ 4 MB, limite de pixels. Nome novo (UUID) gerado no servidor a cada troca; o nome do arquivo enviado nunca é usado. Testes de unidade cobrem EXIF, formatos recusados e tamanho.
- **Exibição**: rota `GET /avatar/<usuario>` (só logado; sem sessão: 401). Valida o formato do @usuario, lê o caminho com a RLS do próprio membro e redireciona (302) para URL assinada de 300 s; sem foto, @usuario inválido ou perfil oculto: GIF transparente de 1 px (mesma resposta, sem diferença que revele algo e sem 404 no console). Cache `private, max-age=60` para a foto e 5 s para o GIF; o proxy não sobrescreve com `no-store` só nesta rota. A CSP não mudou (E2E confere que a imagem carrega).
- **2FA opcional (2)**: ligar usa o fluxo existente (`/2fa/configurar?proxima=...`, destino passado por `destinoSeguro`, sem open redirect; E2E testa `proxima` externo). Desligar exige **código novo** do aplicativo (`challengeAndVerify`) antes do `unenroll`, só para membros; administrador não desliga (a ação recusa e o banco já exige `aal2` nas funções de admin).
- **Abuso (5)**: foto 10/h (Storage e RPC), perfil limitado pelas regras do banco.
- **LGPD (8)**: exclusão de conta e "apagar membro" agora incluem o balde `avatares` (`listar_arquivos_membro` e `arquivos_do_membro`, **guarda de quem pode chamar preservada**, testada: outro membro recebe `sem_permissao`). Anonimizar zera `avatar_path`; o arquivo some pela limpeza em até ~1 h 15 min.
- **Limpeza**: a Edge Function `limpar-instants` (redeployada, versão 2) também remove fotos sem uso há mais de 1 h (trocadas, removidas, de conta anonimizada, uploads abandonados).
- **Auditoria (9)**: trocar a própria foto ou perfil não é ação administrativa; nada novo para `log_auditoria`.
- Testes SQL `supabase/tests/perfil_foto.test.sql`: `TESTES_OK` (anônimo, membro, suspenso, IDOR, regex de caminho, cota, limite de ações, limpeza, guarda de `listar_arquivos_membro`). E2E `configuracoes.spec.ts` (4 testes, axe WCAG 2.2 AA sem violações). Advisors: segurança só com os achados conhecidos e intencionais (as duas RPCs novas aparecem como `security definer` para `authenticated`, por desenho); desempenho só índices ainda sem uso.
- **Residuais**: (a) quem recebe uma URL de foto assinada pode repassá-la por até 5 min (mesmo desenho dos posts; a foto já é visível ao grupo). (b) O desligamento do 2FA depende do limite de tentativas do próprio Supabase Auth para códigos errados. (c) Em telas sem @usuario (ex.: feed salvo offline) o avatar continua sendo as iniciais. (d) Alterar o @usuario muda a URL `/avatar/...`; o cache de 60 s pode mostrar a foto antiga por esse tempo. (e) Termos/privacidade devem citar a foto de perfil (dado pessoal opcional, visível ao grupo).

### Adendo (16/12/2026): limpeza de arquivos órfãos do balde `posts`

- Função `public.posts_arquivos_para_limpar` (`security definer`, `search_path` vazio, **só `service_role`**; anônimo e membro recebem `permission denied`, testado). Lista arquivos do balde `posts` com mais de 1 h que nenhuma linha de `post_imagem` usa. Posts removidos de forma lógica mantêm a linha da imagem e **não** entram (o arquivo continua guardado para a moderação); arquivo recente (publicação em andamento) também não entra. Teste: `supabase/tests/posts_limpeza_orfaos.test.sql` (`TESTES_OK`).
- A Edge Function `limpar-instants` (versão 3) remove esses arquivos pela API do Storage no mesmo ciclo de 15 min. A resposta continua só com contagens (`arquivos`, `marcados`, `avatares`, `posts`).
- Efeito colateral útil: apagar uma conta direto no banco (como na limpeza de contas de teste) deixa os arquivos sem dono, e a limpeza os remove sozinha em até ~1 h 15 min. Não substitui a exclusão pelo app, que remove os arquivos na hora.
- Advisors depois da migration: só os achados conhecidos; a função nova não aparece (nenhum papel de cliente a executa).

### Adendo (16/12/2026): backup semanal do banco (plano gratuito)

- Fluxo `.github/workflows/backup-banco.yml` (semanal + manual): `permissions: {}`, ação de terceiros **fixada por SHA** (`actions/upload-artifact` v7.0.2), sem `checkout`, `timeout` de 20 min. Segredos só no GitHub (`SUPABASE_DB_URL`, `BACKUP_AGE_PUBLIC_KEY`); nada no repositório nem no chat. O dump sai **criptografado com age** usando só a chave pública; a privada fica com o dono. Fica fora do dump: sessões, tokens de renovação, log de autenticação e tokens de uso único (minimização, LGPD). Usuário de leitura dedicado recomendado (`pg_read_all_data`), em vez da senha do `postgres`.
- **Ainda não executado**: depende de o dono criar a chave e cadastrar os dois segredos (`docs/BACKUP.md`) e disparar o fluxo uma vez. **Não cobre** os arquivos do Storage. Risco residual: o artefato criptografado fica 30 dias no GitHub; perder a chave privada inutiliza os backups.
- ~~O workflow `ci.yml` usava ações por tag (`@v4`).~~ **Resolvido em 16/12/2026**: `actions/checkout` e `actions/setup-node` fixadas por SHA (v4.4.0, mesma linha de versão, sem mudança de comportamento) e `.github/dependabot.yml` abre um PR semanal quando houver versão nova. Conferir o primeiro CI verde depois do push.


## Verificado na fatia 9 (notificações push na web / PWA)

Checklist: (1) acesso, (2) autenticação, (3) entrada/saída, (4) mídia, (5) abuso, (6) config, (7) dependências, (8) LGPD, (9) auditoria.

- **Controle de acesso (1)**: tabelas novas `push_assinatura` e `push_preferencia` com RLS ligada, **sem política e sem privilégio** para `anon` e `authenticated`; todo acesso é por funções `security definer` (`search_path` vazio) que validam `membro_ativo()` dentro delas. Funções de serviço (`push_preparar`, `push_resultado`, `vapid_obter`, `vapid_gravar`, `verificar_token_push`) só `service_role` (membro e anônimo recebem `permission denied`, testado). IDOR: `push_remover` só apaga a assinatura do próprio chamador; registrar um endpoint que já existe **transfere** a assinatura ao último dono (aparelho compartilhado) em vez de vazar ou duplicar. Membro suspenso recebe `sem_permissao` em todas as RPCs.
- **SSRF (3)**: o endpoint é uma URL escolhida pelo cliente e o servidor faz requisição a ela. Allowlist de hosts **em três camadas**: constraint no banco (`fcm.googleapis.com`, `*.push.services.mozilla.com`, `web.push.apple.com`, `*.notify.windows.com`; só `https`, sem `userinfo@`, sem IP, sem porta), nova checagem na Edge Function antes de enviar, e checagem na ação do servidor/cliente. Testado: host alheio, `http`, `host@evil`, `169.254.169.254`, chaves curtas/inválidas, nulos.
- **Segredos (6)**: o token entre banco e Edge Function (`push_token`) e a chave privada VAPID são gerados **dentro do banco** (Vault) e nunca passam pelo chat nem pelo repositório; a Edge Function gera o par VAPID na primeira chamada e grava por `vapid_gravar`, que **nunca sobrescreve**. A chave pública é a única exposta ao cliente. Edge Function com `verify_jwt` desligado confere o token por conta própria: sem token ou com token errado devolve 401 (testado em DEV), GET devolve 405; respostas só com contagens.
- **Privacidade (8)**: o corpo do push traz só quem fez o quê (“Fulano curtiu o seu post”); **nunca** o texto do post, do comentário nem prévia de Instant (testado com um marcador no texto). Só envia se a notificação for do próprio destinatário, não lida, com menos de 10 min, ator e destinatário ativos e a preferência ligada. Sair do app remove o aparelho antes de encerrar a sessão; conta apagada leva as assinaturas junto (FK em cascata).
- **Abuso (5)**: registro 20/h por pessoa, no máximo 5 aparelhos, teto de **30 pushes por hora por destinatário**; 5 falhas seguidas ou resposta 404/410 do serviço apagam a assinatura. Gatilho de envio engole erros (nunca derruba a gravação da notificação).
- **Service worker**: `notificationclick` só abre caminhos internos (`caminhoSeguro`, testado em unidade, inclusive `//evil`, `javascript:`, URL absoluta).
- **Dependências (7)**: `web-push` só na Edge Function (versão fixada, `npm:web-push@3.6.7`); nenhum pacote novo no app; `npm audit` com 0 vulnerabilidades.
- **Auditoria (9)**: nenhuma ação administrativa nova.
- **Testes**: `supabase/tests/push_web.test.sql` (`TESTES_OK`); 5 testes de unidade novos (37 no total); E2E `push.spec.ts` (seção, ligar/desligar, preferência gravada, sair remove o aparelho, axe WCAG 2.2 AA sem violações); cadeia completa em DEV: gatilho → pg_net → Edge Function → serviço FCM rejeitou o endpoint falso → assinatura removida (`{"enviados":0,"falhas":0,"removidos":1}`). Advisors: só as RPCs novas como `security definer` para `authenticated` (por desenho) e as duas tabelas sem política (por desenho).
- **Residuais**: (a) entrega real em celular confirmada pelo dono em 16/12 (seguidor e menção). (b) No iPhone/iPad só funciona com o app instalado na Tela de Início (iOS 16.4+). (c) O serviço de push (Google, Mozilla, Apple, Microsoft) vê o endpoint e o título/texto curto da notificação; por isso o texto nunca traz conteúdo do post. (d) A notificação aparece na tela de bloqueio com o nome de quem interagiu. (e) Quem perde o aparelho sem sair mantém a assinatura até 5 falhas/410. (f) Termos/privacidade devem citar o push e o que o serviço de push enxerga.


## Verificado na fatia 10/11 (Android: base, login, 2FA, sessão e feed)

Checklist: (1) acesso, (2) autenticação, (3) entrada/saída, (4) mídia, (5) abuso, (6) config, (7) dependências, (8) LGPD, (9) auditoria.

- **Acesso (1)**: o app não decide permissão: manda só a chave publicável e o token da pessoa; RLS e funções do banco valem como na web. Nenhuma tabela nova nem migration.
- **Autenticação (2)**: senha em campo próprio (`OutlinedSecureTextField`, sem cópia nem sugestão do teclado) e nunca guardada em estado salvo; erro genérico para qualquer falha de login (sem enumeração; mensagens fixas nossas, nunca texto do servidor); código do 2FA só dígitos (testado até com dígitos de largura total); fator **não verificado** não conta como 2FA; sessão parcial só em memória; tokens cifrados (AES-GCM, chave no Keystore, AAD fixa), falha ao decifrar descarta a sessão; renovação serializada; sair limpa o aparelho mesmo sem rede. Administrador sem aal2 é recusado no app (UX; o banco exige aal2 nas funções de admin). `toString` da sessão não mostra tokens.
- **Entrada/saída (3)**: resposta da API limitada a 2 MB; JSON fora do formato vira erro fixo; id do fator validado como UUID antes de entrar no caminho; texto de post exibido como texto puro; nenhuma WebView.
- **Rede/config (6)**: só HTTPS (exigido no construtor e `usesCleartextTraffic=false`), só autoridades do sistema (`network_security_config`), sem redirecionamentos, tempos limite; nada de segredo no repositório; `google-services.json` e chaves de assinatura no `.gitignore`; sem log de rede nem de tokens; `allowBackup=false` e extração de dados excluída.
- **Dependências (7)**: Gradle com SHA-256 da distribuição e do jar do wrapper; `verification-metadata.xml` com hash de 361 componentes (build limpo e sem cache passa); 8 bibliotecas diretas (Compose, Material 3, Activity, Lifecycle, OkHttp, kotlinx.serialization, coroutines + testes). Dependabot não cobre o Gradle de propósito (ele não atualiza o arquivo de hashes e o CI falharia): atualizar à mão, com `--write-verification-metadata`.
- **LGPD (8)**: o app guarda no aparelho só os tokens cifrados; nada de feed em disco; sem analytics nem SDK de terceiros.
- **Testes**: 24 de unidade (servidor falso) + teste ao vivo no DEV com 2FA real. Build de release (R8) compila.
- **Residuais**: (a) **nada foi executado em aparelho/emulador** (sem KVM no ambiente): UI, Keystore e acessibilidade precisam de teste manual; (b) sem fixação de certificado (certificate pinning): o Supabase troca certificados; fica a confiança nas autoridades do sistema; (c) aal2 no app é só para decidir telas; (d) a conta de teste `e2e11.usuario` foi removida do DEV em 16/12; (e) ícone padrão do Android.


## Verificado na fatia 12 (menções @usuario)

Checklist: (1) acesso, (2) autenticação, (3) entrada/saída, (4) mídia, (5) abuso, (6) config, (7) dependências, (8) LGPD, (9) auditoria.

- **Acesso (1)**: `post_mencao` com RLS, sem política e sem privilégio; funções internas (`extrair_mencoes`, `registrar_mencoes`) sem `execute` para anon/membro (`permission denied`, testado). RPCs novas só para `authenticated` e validam `membro_ativo()` por dentro: anônimo e suspenso recebem erro. IDOR: aviso de menção só aparece para o destinatário (testado com terceiro).
- **Entrada/saída (3)**: a marcação é decidida **no banco** a partir do texto salvo (o cliente só sugere); usuários inexistentes, suspensos, o próprio autor e duplicatas são ignorados; sugestão aceita só `[a-z0-9_.]{0,30}` (curinga `%` e injeção viram resultado vazio, testado). No texto, o `@` vira `Link` do React por trechos (sem `dangerouslySetInnerHTML`; HTML no texto continua texto, testado em unidade e E2E).
- **Abuso (5)**: máx. 5 pessoas por post e 30 marcações novas por dia por autor (trava por autor, sem condição de corrida); um aviso por pessoa e por post; sugestões 120/min por pessoa, 8 por consulta; push já tem teto de 30/h por destinatário.
- **Privacidade (8)**: sugestão devolve só `usuario`, `nome` e se eu sigo (sem e-mail/id); o push diz apenas "X marcou você em um post". Marcado pode desligar o push de menções; remover o `@` na edição tira o link. Apagar conta/post apaga `post_mencao` (cascata).
- **Auditoria (9)**: nenhuma ação administrativa nova.
- **Testes**: `supabase/tests/mencoes.test.sql` (`TESTES_OK`), 5 testes de unidade (42 no total), E2E `mencoes.spec.ts` (3, axe WCAG 2.2 AA). Advisors: só os achados esperados (RPCs `security definer` para `authenticated` e tabela sem política, por desenho). `npm audit` 0.
- **Achado durante a entrega**: `sugerir_mencoes` foi criada `stable` mas grava o contador de limite; o PostgREST a rodaria somente leitura. Corrigida na migration `mencoes_sugerir_volatil`.
- **Residuais**: (a) não há bloqueio/silêncio de pessoas na v1: quem é marcado repetidamente só pode desligar o push (o sino continua); denúncia do post existe. (b) A pessoa marcada recebe aviso mesmo sem seguir o autor (decisão do dono). (c) `push_web.test.sql` reexecutado após a mudança de aridade: TESTES_OK. (d) Push de menção não testado em celular real. (e) Contas e convites de teste do DEV foram removidos em 16/12.


## Verificado no ticket 14 (Android: ícone, offline, esqueceu a senha, lembrar)

Checklist: (1) acesso, (2) autenticação, (3) entrada/saída, (4) mídia, (5) abuso, (6) config, (7) dependências, (8) LGPD, (9) auditoria.

- **Acesso (1)**: nenhuma tabela, função ou migration nova no banco. O modo offline não libera nada: abre só com perfil ativo salvo e, para administrador, sessão aal2; ao voltar a rede o servidor decide (`401`/`403` encerra a sessão e apaga a cópia).
- **Autenticação (2)**: recuperação sem enumeração (mensagem fixa igual para conta existente ou não; falha do servidor também vira "enviado"). O token do link é de uso único e vai só na URL da web; a página não o consome ao abrir (anti leitor de e-mail), só no envio. Conta com 2FA precisa do código na troca da senha (o Supabase exige aal2). A segunda tentativa após pedir o código só vale com sessão cuja origem seja o link (`amr` = `otp` há menos de 15 min), então uma sessão comum roubada não troca a senha sem o link. Trocou a senha: `signOut` global. Admin continua exigindo aal2 para entrar, então e-mail comprometido sozinho não rende acesso de administrador. Senha 8–72 validada no servidor.
- **Entrada/saída (3)**: token validado por formato (`[A-Za-z0-9_-]{16,128}`) antes de ir ao Supabase; `type` precisa ser `recovery`; SQLite só com consultas parametrizadas; o JSON da cópia é decodificado com serializador tipado e o perfil lido precisa ter o `id` da conta.
- **Segredos/config (6)**: a senha **nunca** é gravada pelo app (só e-mail em SharedPreferences privado); a senha pode ir ao gerenciador de senhas do Android por preenchimento automático do sistema. `/redefinir-senha` é pública (token na URL): `noindex`, `Cache-Control: private, no-store`, CSP da casa. Nova permissão `ACCESS_NETWORK_STATE` (só estado da rede). Banco e prefs seguem fora do backup (`allowBackup=false`, regras de extração excluem `database` e `sharedpref`).
- **Dependências (7)**: nenhuma biblioteca nova (SQLite e conectividade são do sistema); `npm audit` sem mudança.
- **LGPD (8)**: a cópia local é cifrada (AES-GCM, Keystore), por conta, de no máximo 20 posts por aba, com validade de 14 dias, e **apagada em toda saída da conta**. Perfil salvo guarda só id, @usuario, nome, papel e status.
- **Auditoria (9)**: nenhuma ação administrativa nova.
- **Testes**: Android 48 de unidade (+1 ao vivo, ignorado sem conta) (recuperação, lembrar, abrir offline, cópia por conta e validade, sincronização ao voltar a rede, saída apaga a cópia); web 44 de unidade + E2E `redefinir-senha` (token falso é recusado no Supabase real, sem detalhes) com axe WCAG 2.2 AA.
- **Residuais**: (a) o caminho feliz da redefinição (token real) e a entrega do e-mail **não foram testados**: dependem do modelo de e-mail e do SMTP do Supabase, que só o dono configura; (b) o SMTP padrão do Supabase só envia a e-mails da própria equipe e com limite muito baixo: sem SMTP próprio o membro **não recebe** o link; (c) `CacheSqlite`, Keystore e preenchimento automático não rodam em teste de unidade (sem aparelho): conferir a mão; (d) perfil salvo pode mostrar por alguns instantes uma conta já suspensa enquanto o aparelho está sem internet; (e) a conta que perde o e-mail perde a recuperação (não há método alternativo, por desenho); (f) a web ainda não tem o link "Esqueci minha senha" no login, só o app.


## Verificado no ticket 15 (Android: layout mobile e imagens dos posts)

- **Acesso/mídia (1, 4)**: imagens só por URL assinada de 5 min, pedida com o token da pessoa (a política do Storage continua decidindo). O app só aceita caminho no formato gerado pelo servidor (`pasta/pasta/n.webp`, sem `..`, espaço ou esquema), no máximo 8 por pedido; descarta qualquer URL devolvida que não seja deste mesmo projeto, bucket `posts` e esquema (SSRF/URL de fora, testado). Download com teto de 8 MB; decodificação recusa imagem inválida ou acima de ~25 megapixels e reduz por amostragem.
- **Privacidade (8)**: imagens ficam **só em memória** (24 MB) e são apagadas ao sair da conta; nada de imagem em disco. O modo offline continua guardando só texto (cifrado).
- **Entrada/saída (3)**: texto e `alt` do autor aparecem como texto puro; sem WebView nem HTML.
- **Dependências (7)**: nenhuma nova (ícones são vetores próprios com os mesmos traços da web).
- **Testes**: 53 de unidade (inclui URLs assinadas, host de fora, resposta enorme, ícones montam, destinos); lint e release ok.
- **Residuais**: (a) layout e gestos não foram vistos em aparelho (sem emulador no ambiente); (b) imagens não ficam salvas para o modo offline (viram bloco neutro); (c) a URL assinada de 5 min pode expirar em listas longas abertas por muito tempo (a imagem volta a ser pedida ao rolar de volta, pois o cache em memória a guarda só enquanto couber).


## Verificado no ticket 16 (Android: preparo para o Google Play)

- **Segredos/config (6)**: chave de assinatura só em `keystore.properties` (e `*.jks`, `*.aab` no `.gitignore`); URL e chave **publicável** de produção entram por `-P`/variável de ambiente, nunca a `service_role`. O Gradle **barra** release apontando para o DEV ou sem chave de assinatura (testado nos dois casos). AAB de teste conferido: assinado (`jar verified`), URL informada presente e nenhuma referência ao projeto DEV no código compilado.
- **Dependências (7)**: `bundleRelease` passa com a verificação de hashes existente, sem componente novo.
- **LGPD (8)**: ficha da loja e Data safety descrevem só o que o app coleta (e-mail, nome, @usuário, conteúdo); exclusão de conta pela web informada no formulário do Google.
- **Residuais**: (a) o primeiro release real depende de o dono criar o projeto de produção; (b) a chave de upload perdida exige reset junto ao Google; (c) o app de release ainda não foi executado em aparelho; (d) capturas de tela da loja dependem de um celular.

## Produção no Supabase (São Paulo), 16/12/2026
Projeto `nmgeoffslepvnayrqypt` criado em `sa-east-1` (o primeiro, em us-east-2, foi descartado: região não muda).
Verificado: 25 migrations aplicadas na ordem do repositório; advisors de segurança só com o esperado (RLS sem política em tabelas acessadas só por função, `pre_cadastro` aberta ao anônimo de propósito, funções `security definer` liberadas só a `authenticated` com validação interna); advisors de performance só com índices ainda sem uso (banco vazio); baldes `posts`, `instants` e `avatares` privados com limites de tamanho; nenhuma tabela pública sem RLS; Edge Functions com Verify JWT desligado e autenticação pelo token do Vault; tokens, VAPID e URLs só no Vault; cron ativo.
Pendente (só pelo painel, dono): SMTP, modelo "Reset Password", Site URL, MFA TOTP, proteção contra senha vazada (plano Pro), variáveis da Vercel, primeiro admin com 2FA.

## Verificado no ticket 17 (Android: curtir, comentar, menu do post)

- **Controle de acesso (1)**: nenhuma regra no cliente; permissão, limites, janela de 30 min e contadores seguem nas funções do banco (já testadas no RLS da web). O app só esconde botões (Editar/Excluir só no que é do usuário), e isso não é barreira.
- **Entrada e saída (3)**: ids viram UUID validado antes de ir à rede (teste: `../x` não gera requisição); nome da RPC por lista de caracteres; `tipo` de denúncia só `post`/`comentario`; texto validado (tamanho em pontos de código, sem caracteres de controle, incluindo NUL) e revalidado no banco; comentários e posts renderizados como texto puro (Compose não interpreta HTML).
- **Vazamento de erro (6)**: do corpo de erro do PostgREST só passa um código da lista fixa; qualquer outro texto vira mensagem genérica (teste com mensagem interna simulada).
- **Abuso (5)**: botões travados durante o envio (sem duplo toque); comentários paginados; limites de ações no banco (`limite_acoes`, `limite_comentarios`, `limite_denuncias`) com mensagem própria.
- **Acessibilidade**: alvos de toque ≥ 48dp, rótulos semânticos, diálogos com botão de cancelar.
- **Residuais**: layout e gestos ainda não vistos em aparelho (sem emulador aqui); a lista de comentários não é salva para o modo offline (só o feed).

## Cadastro bloqueado por limite de e-mail do Auth (16/12/2026, produção)
- **Fato**: `POST /signup` devolveu 429 `over_email_send_rate_limit` repetidas vezes. Com "Confirm email" ligado e sem SMTP próprio, o Supabase envia no máximo poucos e-mails por hora; a cota acabou e nenhum cadastro novo passa (o convite fica intacto, pois nada é gravado).
- **Correção imediata (dono, painel)**: desligar "Confirm email" até existir SMTP próprio; depois, SMTP (Resend/Brevo etc.) e religar.
- **Código**: o formulário agora mostra mensagem própria para esse erro, em vez de "não foi possível criar a conta".
- **Observação (severidade baixa)**: houve tentativas de `/signup` com e-mails sem convite (nenhum usuário foi criado: o gatilho `cadastro_validar` segue barrando). Cada tentativa gasta cota de e-mail, então o Auth direto pode ser usado para esgotar a cota; o SMTP próprio e o limite por IP do Auth reduzem isso. Acompanhar nos logs de Auth.

## Verificado no ticket 18 (Android: publicar)
- **Mídia (4)**: o tipo é lido da assinatura do arquivo (`outMimeType`), não da extensão; só JPEG/PNG/WebP, ≤ 40 milhões de pixels e ≤ 25 MB na entrada (contra bomba de descompressão); só uri `content://` (nada de `file://`); a recodificação descarta EXIF/GPS e aplica a rotação; saída ≤ 4 MB (o balde aceita 5). Nome do arquivo gerado no app a partir do id do usuário e de um UUID novo; nada do usuário entra no caminho. O banco só aceita caminho `<uid>/<post>/<n>.webp|jpg` com objeto existente de 1 a 5 MB, e a política do Storage só deixa gravar na própria pasta, com teto de 120 arquivos/hora.
- **Entrada (3)**: texto validado no app (280 pontos, sem controle, inclusive NUL) e revalidado no banco; texto alternativo ≤ 200; consulta de menção só `[a-z0-9_.]{0,30}` (testado que o resto nem vai à rede); menções validadas só no banco.
- **Abuso (5)**: botão travado durante preparo e envio; limites de post, menção e Storage no banco; sugestões com limite de 120/h no banco e espera de 250 ms no app.
- **Erros (6)**: só códigos da lista fixa viram mensagem; texto do servidor não aparece.
- **Residual (média/baixa)**: no app a imagem sobe direto ao Storage, sem o reencode do servidor que a web faz (sharp). Um cliente adulterado da própria conta poderia guardar uma imagem sem limpeza de metadados no balde privado; só quem for autorizado a ver o post recebe URL assinada de 5 min. Para fechar de vez, mover o envio para uma Edge Function que reencoda (anotado para depois). Também: o fluxo ainda não foi visto em aparelho.

## Verificado no ticket 19 (Android: pessoas e perfil)
- **Controle de acesso (1)**: nenhuma regra nova no cliente. Perfis vêm de `perfil` sob RLS (só membro ativo; só perfis ativos ou o próprio, então suspenso/removido some); `perfil` não tem coluna de e-mail (fica em `auth.users`), e o app pede só `id,usuario,nome,bio,cargo,setor`. Seguir/deixar de seguir validam chamador, limite e "não seguir a si mesmo" dentro das funções. IDOR: pedir o perfil/posts de outro id só devolve o que a RLS já mostra a qualquer membro.
- **Entrada (3)**: `@usuario` só entra na URL de consulta se casar `^[a-z0-9_.]{3,30}$` (nada de `&`, `=` ou `*`; testado) e ids são UUID validados; consulta de busca cortada em 40 caracteres, e o banco escapa `%`, `_` e `\`. Nome, bio, cargo e setor são exibidos como texto puro.
- **Abuso (5)**: listas paginadas por cursor (20 por página, máx. 50 no banco); botões travados enquanto a ação roda; espera de 300 ms na busca; `limite_acoes` do banco com mensagem própria.
- **Erros (6)**: só códigos fixos (`seguir_si_mesmo`, `perfil_nao_encontrado`, `limite_acoes`) viram mensagem.
- **LGPD (8)**: o app não guarda lista de pessoas em disco (só o feed fica no cache cifrado, apagado ao sair).
- **Observação (informativa)**: os contadores do perfil vêm de contagem exata na tabela `seguidor` (legível a qualquer membro ativo, como na web). É a mesma exposição que a web já tem; com poucas centenas de membros o custo é pequeno. Se crescer, trocar por colunas de contador mantidas por gatilho.

## Verificado no ticket 20 (Android: notificações)
- **Controle de acesso (1)**: a lista é filtrada pelo banco por `destinatario_id = auth.uid()` (função `security invoker` com RLS); o app não envia id de usuário. Abrir post por id usa `feed_posts` (a RLS esconde post removido ou de conta inativa).
- **Entrada e saída (3)**: a frase é montada no app com lista fixa por tipo; o código de reação só vira emoji se estiver na lista (testado com `<script>`); trechos de post e comentário e o texto do aviso entram como texto puro, com caracteres de controle trocados por espaço; o destino só existe se o `@usuario` e o id do post tiverem o formato esperado (testado com `../x`).
- **Abuso (5)**: lista paginada (20, máx. 50 no banco); consulta do selo devolve só um número (teto 99) a cada 60 s e só com o app visível; "marcar tudo" é uma chamada só.
- **Erros (6)**: só códigos fixos viram mensagem.
- **LGPD (8)**: notificações não são salvas no aparelho (nem no cache do feed).

## Verificado no ticket 21 (Android: Instants)
- **Controle de acesso (1)**: nada decidido no app. Mútuos, limite diário (20), visualização única, expiração e "só o destinatário lê" ficam em `enviar_instant`, `abrir_instant` e na política do Storage (leitura só até 60 s depois de abrir). O app só chama a função e usa a URL assinada de 30 s que o próprio Storage entrega.
- **Mídia (4)**: a foto vem da câmera do sistema gravada num arquivo do cache privado do app (FileProvider restrito à pasta `instants/`, não exportado); é relida, tem a rotação aplicada, é reduzida a 1280 px e recodificada em JPEG ≤ 1 MB (descarta EXIF/GPS); o arquivo temporário é apagado depois do envio ou ao descartar; nome gerado no app (`<usuário>/<uuid>.jpg`); o banco ainda confere existência e tamanho. O app não pede permissão de câmera (a câmera do sistema tira a foto).
- **Cache e privacidade (7, 8)**: o Instant recebido é baixado direto para a memória (sem OkHttp cache, sem cache de imagens do feed, sem disco) e descartado ao fechar; `FLAG_SECURE` enquanto aberto; o caminho do arquivo só é aceito no formato `<uuid>/<uuid>.jpg` e a URL assinada só no balde `instants` do mesmo host.
- **Entrada (3)**: legenda validada (100 pontos, sem controle) no app e no banco; reação só da lista de 6 códigos (testado); denúncia de tipo `instant` com motivo fixo e detalhe ≤ 300; silenciar resolve o id por `@usuario` validado.
- **Abuso (5)**: botões travados durante envio e abertura; limites de 20/dia, 6 envios/h, 30 aberturas e 30 reações no banco; consulta da caixa (até 50) a cada 60 s só com o app visível.
- **Erros (6)**: só códigos fixos viram mensagem.
- **Residual**: "só pela câmera" é regra de interface (a câmera do sistema pode ser substituída por outro app; o servidor não prova a origem); `FLAG_SECURE` não impede fotografar a tela com outro aparelho. Se o app for fechado com o Instant aberto, ele já conta como visto (por desenho).

## Verificado no ticket 22 (Android: ampliar foto, câmera na publicação)
- 4 Mídia: foto da câmera passa pelo mesmo processador das da galeria (tipo real, tamanho, rotação, WebP, sem EXIF); arquivo temporário em cache privado, nome UUID gerado no app, FileProvider limitado a `instants/` e `publicar/`, apagado após o uso.
- 3 Visualizador não baixa nada novo nem interpreta texto do usuário (alt só como descrição de acessibilidade).

## Verificado no ticket 23 (responder comentário) — aplicada na produção em 16/12/2026; testes SQL ainda por rodar no dev
- 1 Acesso: `comentar` valida chamador, post visível, comentário de origem do mesmo post, não removido e de autor ativo, com a mesma mensagem para todos os casos (sem enumeração/IDOR); `listar_respostas` e `listar_comentarios` são `security invoker` e passam pela RLS; execute revogado de public/anon. Testes SQL escritos (anônimo, suspenso, outro post, inexistente, remoção em cascata) — **pendente rodar no dev**.
- 5 Abuso: mesmo limite de 10 comentários/min; uma notificação não lida por par; sem cadeia (resposta de resposta vai para a raiz); listagem paginada e indexada (`comentario_resposta_idx`).
- 3 Texto de resposta é texto puro, mesma validação de 500 caracteres no banco.
- Residual: web ainda não mostra respostas (só a notificação). Cliente antigo continua chamando `comentar` com 3 argumentos (padrão null).

## Verificado no ticket 24 (web: respostas, foto ampliada, câmera/galeria, carregamento)
- 1/3 Server Actions `enviarComentario(…, respostaA?)` e `carregarRespostas` validam UUID e tamanho no servidor; permissão, raiz, limite e contadores continuam do banco (`comentar`, `listar_respostas`, RLS). Erro do banco vira código curto (`sumiu`, `limite`…), nunca mensagem interna.
- 3 Texto de resposta renderizado como texto (React escapa), sem `dangerouslySetInnerHTML`. Cursor de respostas passa por `decodificarTempo` (validado).
- 4 Câmera: `<input capture>` entrega um arquivo comum, validado por `tipoAceito` e reprocessado (`reduzirImagem`, JPEG sem EXIF) como a galeria; o servidor continua conferindo tipo real e tamanho no envio.
- Visualizador usa só as URLs assinadas já presentes na página (nenhum pedido novo), `<dialog>` nativo com foco contido, `referrerPolicy="no-referrer"`.
- Residual: câmera no desktop cai no seletor de arquivos (comportamento do navegador).

## Verificado no ticket 25 (Android: Configurações)
- 1 Acesso: nada decidido no app. `atualizar_perfil`, `definir_avatar` e `remover_avatar` validam o chamador, tamanho, formato e limite no banco; o app só espelha as regras para avisar cedo. O perfil lido é sempre o da sessão (id vindo do token, UUID validado), sem IDOR.
- 3 Entrada: tamanhos e caracteres de controle validados no app e de novo no banco; só mensagens fixas para os códigos do banco (lista branca).
- 4 Mídia: foto reprocessada (tipo real, rotação, 512 px, WebP sem EXIF, ≤150 KB); nome `<uid>/<uuid>.webp` gerado no app; bucket privado, leitura por URL assinada de 60 s com caminho e balde conferidos; se o banco recusar, o arquivo enviado é apagado; a foto antiga é apagada ao trocar.
- 6/8 Privacidade: a foto vai só para a memória (sem cache em disco); nada novo em logs.
- Residual: a foto de perfil só é mostrada nas Configurações (as outras telas usam iniciais). 2FA e exclusão de conta continuam só na web.

## Verificado no ticket 26 (duplo toque para curtir, web e Android)
- 1 O duplo toque chama a mesma ação `curtir` (RPC com permissão, limite e contador no banco); só curte (nunca descurte); trava de reentrada (`ocupado`) evita rajada de pedidos por toques repetidos; falha reverte o estado e mostra mensagem fixa.

## Ticket 27: reações
- Controle de acesso: `comentario_reacao` com RLS e sem política (nada direto); funções security definer, `search_path` vazio, execute revogado de public/anon. Testes: anônimo, membro, suspenso, alvo removido, id inexistente.
- IDOR/vazamento: leituras só devolvem alvos que `post_visivel`/`comentario_visivel` permitem; no máximo 50 ids; só contagens e a minha reação (não revela quem reagiu).
- Entrada: código validado na lista fixa no cliente, na Server Action e no banco; ids validados como UUID.
- Abuso: limite `consumir_limite('curtir', 60)` por minuto em reagir/remover.
- Residual: o limite compartilha a ação `curtir` (60/min somando posts e comentários); aceitável.

## Ticket 28: figurinhas
- Acesso: `figurinha` com RLS (só leitura a membro ativo de não removidas; escrita só por funções definer, `search_path` vazio, execute só authenticated). Storage: inserir só nome `<64 hex>.webp`, sem sobrescrever, 20 envios/hora; ler só figurinha registrada e não removida; apagar só envio próprio ainda não registrado. Testes SQL: anônimo, membro, suspenso, admin, hash/tamanho inválidos, removida.
- Entrada (web): tipo decidido pelo conteúdo (libvips), 2 MB de entrada, limite de pixels, quadros e duração (bomba de descompressão), reencode sem metadados, hash calculado no servidor.
- Abuso: 30 criadas por pessoa + 20/dia + 20 usos/hora (banco); biblioteca paginada (≤50).
- Moderação: denúncia do comentário que contém a figurinha (já existe) e `admin_remover_figurinha` com auditoria; figurinha removida some de todos os comentários e o hash fica bloqueado (o mesmo conteúdo não volta).
- Dedupe por hash: **risco residual (baixo)**: no Android o hash é calculado pelo aparelho. Um cliente adulterado poderia registrar uma figurinha cujo arquivo não corresponde ao hash e "envenenar" um hash popular antes de alguém usá-lo. O banco confere só existência e tamanho do objeto. Mitigação: contas nomeadas e convidadas, limite de criações, remoção administrativa. Correção completa (futura): Edge Function que baixa o objeto, confere assinatura WebP e SHA-256 antes de registrar.
- Residual: a UI administrativa para remover figurinha ainda não existe (a função existe; por ora pelo SQL do painel Supabase ou removendo o comentário). O arquivo de figurinha removida permanece no balde (inacessível por política).
- LGPD: figurinha é conteúdo escolhido pela pessoa; se a conta é apagada, `criador_id` vira nulo e a figurinha segue na biblioteca comum (dado não identifica a pessoa). Se for preciso apagar, o admin remove.

## Ticket 29 — som nas figurinhas
- Verificado: assinatura do áudio checada no servidor web (OggS/EBML/ftyp/ID3-MP3); limite 40 KB no cliente, na função e no bucket (mime restrito); nomes gerados por hash (sem path traversal; regex nos dois clientes); bucket privado com URL assinada; função `security definer`, `search_path=''`, execute só `authenticated`; CSP `media-src` restrito; microfone liberado só em `/post/:id`.
- Residual (baixo): a duração de 3 s é imposta só pelo gravador do cliente; o teto de 40 KB limita o abuso. Android pode enviar áudio qualquer dentro do teto (sem validação de assinatura no servidor) — fechar com Edge Function de verificação.
- Residual (baixo): hash-poisoning no Android (hash declarado pelo cliente), igual ao T28.
- LGPD: voz é dado pessoal; o som é gravado só por ação explícita, fica em figurinha de biblioteca comum e é removível por `admin_remover_figurinha`.

## Incidente T28/T29 — imagens sem carregar (16/12/2026)
- Causa: `figurinhas_storage_select` (storage.objects) lê `public.figurinha`, e `authenticated` não tinha SELECT na tabela; o Postgres avalia todas as policies permissivas, então a assinatura de URL de TODOS os buckets devolvia 400. Também quebrava `listar_figurinhas`.
- Correção: `20261216200000_figurinha_grants.sql` (SELECT só nas colunas usadas; hash/bytes/removido_por fechados). Teste de regressão em `figurinhas.test.sql`.
- Lição: toda policy de Storage que consulta tabela exige conferir `has_table_privilege`/SELECT do papel; testar leitura de TODOS os buckets após migration de Storage.
- Aplicada em produção em 16/12/2026 por ordem do dono, com a manutenção ligada. Conferido como membro: Storage lê posts (9) e avatares (6); `hash` segue com permission denied.

## Ticket 30 — upload de figurinha
- Causa e correção em `issues/30-figurinha-upload.md`. Exposição nova: o dono lê só o que ele mesmo enviou (owner_id = auth.uid()); figurinha removida pelo admin deixa de ser legível também para o dono; os demais membros seguem lendo só o registrado e não removido.
- Residual (baixo): arquivo enviado e nunca registrado fica órfão no bucket até o dono removê-lo (a policy de DELETE permite); falta rotina de limpeza de órfãos.

## Ticket 32 — menções em comentários
- Verificado: 1 tabela com RLS sem política e sem grant; leitura só por `mencoes_de_comentarios` (definer, `search_path=''`, execute só `authenticated`, valida membro ativo, comentário não removido e post visível); `registrar_mencoes_comentario` fica em `private` sem execute para clientes; 2 sem IDOR (o id do comentário só devolve usernames públicos de marcados); 3 menção validada só no banco (ativo, ≠ autor, ≤ 5), texto renderizado como nó React (sem HTML bruto); 5 limite de 30 marcações/24 h somando posts e comentários (lock por autor); 8 e-mail nunca exposto.
- Residual (baixo): quem foi marcado e depois suspenso some da lista de menções (comportamento igual ao de posts).
- A migration recria `private.registrar_mencoes` (posts) só para ajustar o ON CONFLICT ao novo índice parcial e somar comentários no limite diário.
- Tickets 30 e 32 aplicados em produção em 16/12/2026 por ordem do dono, com a manutenção ligada. Conferido: funções definer/search_path vazio/anon=false; comentario_mencao fechada (permission denied); Storage lê posts e avatares como membro; advisors sem novidade além de comentario_mencao (rls_enabled_no_policy, por desenho).

## Ticket 33 — upload de figurinha (recursão na policy de INSERT)
- Causa real (o ticket 30 não bastava): `figurinhas_storage_insert` contava os envios da última hora com SELECT em `storage.objects` dentro da própria policy → ERRO 42P17 "infinite recursion detected in policy for relation objects" (Storage devolve 400). Reproduzido em produção com INSERT simulado como membro dentro de bloco que termina em erro (nada gravado; confirmado 0 objetos e policy antiga intacta).
- Correção: `20261216230000_figurinha_cota_recursao.sql`; cota em `private.cota_envio_figurinhas_ok` (definer, `search_path=''`, execute revogado de public/anon, liberado a `authenticated`), mesmo padrão de posts/avatares/instants. Mesma regra: 20 arquivos/hora por pessoa.
- Validado na simulação revertida: INSERT como membro OK, leitura do próprio arquivo OK, posts/avatares seguem legíveis. Teste de regressão em `figurinhas.test.sql` (insere como membro, não como superusuário; não rodou, dev inacessível).
- Lição: teste de policy de Storage precisa inserir COMO o papel `authenticated`; inserir como superusuário (como fiz no ticket 30) não passa pela RLS e esconde esse tipo de erro. Policy nunca consulta a própria tabela: usar função definer.
- Aplicada em produção em 16/12/2026 por ordem do dono, com a manutenção ligada. Conferido: função definer, `search_path=''`, anon/public sem execute, authenticated com execute; policy nova sem consulta a storage.objects; INSERT simulado e revertido como membro OK, nome inválido barrado (42501), posts/avatares/instants legíveis; bucket figurinhas com 0 objetos; advisors sem novidade.

## Ticket 34 — jogo na tela de manutenção
- Verificado: 3 entrada: a cópia da foto lida do localStorage só vale se casar `data:image/(webp|png|jpeg);base64,…` com teto de tamanho (SVG e URL recusados; testes), @usuário e nome validados, sem `dangerouslySetInnerHTML`; 6 a resposta de manutenção (503) agora leva CSP com nonce (antes saía sem CSP) e nenhuma origem nova foi liberada; 8 LGPD: a foto fica só no aparelho, 24 h, apagada em /entrar, nunca enviada; 5 sem custo de servidor (tudo no cliente, nenhuma chamada ao banco na tela de manutenção).
- CORS do Storage conferido (`*`), então a foto pode ser reduzida no navegador; sem CORS o jogo cairia nas iniciais.
- Residual (baixo): em aparelho compartilhado, se a sessão expirar sem a pessoa abrir /entrar, a foto reduzida dela fica até 24 h (mesmo critério do feed offline). Quem tem XSS já lê o que a tela mostra; não amplia a superfície.
- Residual (info): o service worker recebe 503 em `/sw.js` durante a manutenção (já ocorria); só gera ruído no console.

## Ticket 35 — interruptor de manutenção no painel
- Verificado: 1 tabela `manutencao_estado` com RLS e sem política nem grant (leitura/escrita só por função); `admin_definir_manutencao` e `admin_estado_manutencao` definer, `search_path=''`, `private.exigir_admin()` (admin ativo + 2FA aal2), execute revogado de public/anon e liberado só a `authenticated`; teste SQL cobre anônimo, membro, admin sem 2FA e admin com 2FA; 3 motivo validado no banco e na action, confirmação ao ativar, flag `boolean` sem texto livre; 6 o proxy usa só a chave PUBLICÁVEL (nenhum token da Vercel no app); 5 leitura com cache de 5 s, uma consulta por vez e timeout de 1,5 s; 9 as duas ações vão para `log_auditoria` com motivo.
- Exposição consciente: `public.status_manutencao()` é executável por `anon` (o proxy e o app Android precisam saber sem sessão). Devolve só um boolean, o mesmo dado que `/api/status` já mostra; o advisor passa a avisar `anon_security_definer_function_executable` para ela, como já faz para `pre_cadastro` (por desenho).
- Residual (baixo): falha aberta: se o banco não responder, uma instância nova assume "desligada" (o site já estaria fora do ar de qualquer forma; para esse caso existe a variável `MANUTENCAO=1`). A mudança leva até ~10 s por instância.
- Residual (baixo): com a manutenção ligada pelo painel, `/entrar`, `/2fa` e `/2fa/configurar` seguem abertos (necessário para o administrador entrar e desligar); são páginas públicas que já existem e não expõem dado.
- Residual (depende do dono): o painel exige 2FA do administrador; ele precisa estar configurado para usar a tela (como nas demais telas de admin).
- Ticket 35 aplicado em produção em 16/12/2026 por ordem do dono, com a manutenção ligada pela variável. Conferido: 3 funções definer com `search_path=''`, `status_manutencao` com execute para anon e authenticated, as duas de admin só para authenticated, public sem execute; tabela com RLS, sem política e sem grant; simulação revertida (anônimo barrado, admin sem 2FA barrado, admin com 2FA liga/desliga/audita, repetição barrada); Storage legível como membro (posts, avatares, figurinhas); advisors só com os itens esperados (anon em `status_manutencao`, authenticated nas de admin, `manutencao_estado` sem política).
- Teste real pelo dono logo após o deploy: `junior.leme` ativou (19:17, "Teste") e desativou (19:18, "teste testado") pelo painel; a tela de manutenção apareceu e o site voltou, e as duas ações constam na auditoria.

## Ticket 36 — sala multiplayer (versus) na tela de manutenção
- Escopo: nenhuma migration, nenhuma tabela, nenhuma função no banco. O jogo usa um canal PÚBLICO de Broadcast + Presence do Supabase Realtime (`estagram-jogo-manutencao-v1`) com a chave publicável, sem login. Não passa dado de membro: só apelido livre, id aleatório de sessão e o estado do jogo. Foto e @usuário ficam de fora de propósito (decisão do dono: "apelido, sem ícone").
- Verificado (3, entrada): tudo que chega dos outros é entrada hostil e passa por `protocolo.ts`: apelido (2–12 caracteres, letras/números/espaço/`._-`, nunca vira HTML; desenhado em canvas e como texto do React), ids de formato fixo, comando só nos formatos exatos, snapshot com tipo, faixa, tamanho (6000 bytes), vagas e ids sem repetição; testes de adulteração em `sala.test.ts`.
- Verificado (5, abuso): sala com no máximo 4 jogadores (quinto só assiste), estado a 8 Hz e comandos só quando muda (dentro dos 100 msg/s do plano gratuito), host limita cada jogador a 20 comandos/s, tick cortado em 100 ms.
- Verificado (6, configuração): CSP ganhou só `wss://<host do Supabase>` em `connect-src` (antes bloqueava o WebSocket); demais diretivas intactas; nenhum segredo novo (só `NEXT_PUBLIC_*` já públicas). Cliente supabase-js sem persistir sessão. Carregado sob demanda: quem não entra na sala não abre conexão.
- Residual (baixo, aceito): canal público sem autenticação. Qualquer pessoa que conheça a URL e a chave publicável (ambas públicas) pode entrar no canal, forjar a presença mais antiga e virar "host", ou publicar estados válidos falsos. Efeito máximo: estragar a partida de um minigame. Nada de dados nem de permissões depende disso. Se virar problema: canal privado com autorização por RLS em `realtime.messages` (exigiria login, que não existe em manutenção) ou sala por convite.
- Residual (baixo): apelido livre pode ser ofensivo; só aparece para quem está na mesma sala no momento e não é gravado. Sem moderação (fora do escopo).
- Residual (info): plano gratuito do Realtime = 200 conexões, 100 msg/s, 20 eventos de presença/s. Com 4 por sala e 1 sala global está folgado, mas muitas pessoas na manutenção ao mesmo tempo deixam as demais em "treino". Mais que isso exige Pro. As configurações "Allow public access" do Realtime precisam continuar ligadas.
- Teste: motor (13), protocolo e sala (14, com relé em memória, troca de host e mensagens forjadas) e E2E local com dois navegadores headless contra um Realtime falso (entrada, contagem, comando do convidado, bomba, saída do host). Não testado no Realtime real do Supabase em produção a partir da UI (só o probe cru de canal público, que funcionou).
- Ticket 36 publicado em produção em 16/12/2026 (deploy a pedido do dono, sem migration). Teste real do dono no Realtime de produção: OK.

## Testes SQL rodados em 16/12/2026 (produção, transação revertida)
- Contexto: o dono informou que não existe mais projeto dev; só a produção (`nmgeoffslepvnayrqypt`). Por pedido expresso dele, os 5 testes pendentes rodaram na produção, cada um terminando com `raise exception 'TESTES_OK_REVERTIDO'` (o erro final desfaz tudo). Conferido depois: nenhum schema `teste`, usuário ou convite de teste restou; manutenção desligada; Storage de figurinhas intacto (3 objetos).
- Passaram: `manutencao`, `respostas_comentario`, `reacoes`, `figurinhas`, `mencoes_comentarios` (os dois últimos incluem o upload de figurinha como membro, a regressão do ticket 33).
- O que a execução revelou:
  1. **Bug de teste** (corrigido): `teste.erro` comparava com `position()` literal, então `'a|b'` nunca casava. Agora é regex (`!~`).
  2. **Bug de teste** (corrigido): figurinhas lia `public.figurinha` como membro (a tabela é fechada de propósito) e chamava função de admin sem `aal2`; asserções de contagem agora ignoram dados reais da produção.
  3. **Achado real, baixo (reações)**: `reagir_post(post, null)` e `reagir_comentario(id, null)` passam pela validação (`private.reacao_ok(null)` devolve nulo, e `not nulo` não dispara) e só falham no NOT NULL da coluna, com mensagem crua em vez de `reacao_invalida`. Nada é gravado; o efeito é um erro interno exposto ao chamador. Correção: `reacao_ok` tratar nulo como inválido (corrigido em 16/12/2026 pela migration `20261216250000_reacao_ok_nulo.sql`, aplicada em produção).
  4. **Divergência de produto (respostas)**: quem responde a uma *resposta* gera aviso só para o autor da raiz (a resposta é anexada à raiz); quem escreveu a resposta intermediária não é avisado. O teste original esperava avisar. O teste foi alinhado ao comportamento atual; avisar o autor da resposta exigiria guardar o pai real e uma migration. Decisão do dono: aprovada; migration `20261216260000_resposta_avisa_autor_da_resposta.sql` aplicada em produção (avisa também o autor da resposta intermediária).
- Os dois testes que o dev antigo já tinha rodado (`instants*`, etc.) não foram reexecutados nesta data.

## Ticket 37 — tickets de sugestão e problema

Verificado: (1) tabela fechada (RLS, sem política, sem grants); funções `security definer` com `search_path=''`, execute só para `authenticated`; autor só vê os próprios (sem IDOR); admin exige 2FA (`exigir_admin`); suspenso não abre nem lista. (2) sem e-mail na listagem admin. (3) validação no servidor e no banco (tamanho, controle, tipo/situação enum); texto exibido como texto React (sem HTML), `pagina` só caminho interno (regex no cliente, no servidor e no check da coluna). (5) limite 5/h e 20 abertos; listas paginadas e com índice. (8) texto livre pode conter dado pessoal digitado pela pessoa: aviso no diálogo; some com a conta (`on delete cascade`). (9) toda mudança de situação grava `ticket_atualizado` em `log_auditoria`.
Residual (baixa): sem anexo/print por desenho; texto livre não é filtrado para dado pessoal.
Estado: migration NÃO aplicada em produção ainda (aguarda aprovação do dono). Teste SQL passou em produção em transação revertida (migration + teste juntos, tudo desfeito).

## Tickets 38 e 39 — quem reagiu e presença online

Verificado: (1) `quem_reagiu` e as funções de presença são `security definer` com `search_path=''`, execute só para `authenticated`, membro ativo validado dentro; tabela `presenca` fechada (RLS, sem grants); anônimo, suspenso e alvo removido ou inexistente recusados (testado); suspenso não aparece online nem na lista de reações. (3) ids validados como uuid e limites (100 ids, 100 linhas) no servidor e no banco; nomes e @ renderizados como texto React. (5) batimento só grava a cada 20 s; consultas em lote com teto. (8) privacidade: **mudança** — antes só o total de reações era público; agora membros ativos veem quem reagiu (decisão do dono, 16/12/2026). Presença: quem desliga aparece offline; dado é só um horário por pessoa, apagado com a conta (cascade). Sem log de presença.
Residual (baixa): presença revela horário de atividade aproximado a todos os membros (por design, com opção de ocultar); batimento gera uma chamada por minuto por aba aberta (custo, não risco).
Estado: migrations `20261216290000` e `20261216300000` NÃO aplicadas em produção (aguardam o dono). Teste `quem_reagiu_presenca.test.sql` passou em produção em transação revertida; nada ficou para trás.

## Ticket 40 — Android (tickets, quem reagiu, presença)
- Achado e corrigido no mesmo ticket: a validação de `p_pagina` no app aceitava `//host` (open redirect em potencial no painel); regex agora recusa `//` no início (teste `SocialTest`). O banco já descartava valores fora do padrão.
- Residual: nenhum novo. O APK 0.3.0 é de teste (chave de debug); o AAB da Play deve ser gerado na máquina do dono com versionCode ≥ 3.

## Ticket 43 — enquetes (17/12/2026)
Verificado: RLS ligada e sem grants diretos nas 3 tabelas; funções `security definer` com `search_path = ''`, chamador validado dentro (`membro_ativo`, `post_visivel`), execute só para `authenticated`; voto anônimo e resultado oculto antes de votar (o JSON só traz contagem a quem votou, ao autor ou após encerrar); criação atômica (post + enquete); voto serializado por advisory lock e limitado a 60/min (`consumir_limite`); opção de outra enquete e enquete encerrada rejeitadas; entrada validada no servidor (web) e no banco; saída escapada pelo React; parser defensivo no cliente. `npm audit` 0. Residual: o autor vê a contagem parcial enquanto aberta (decisão de produto).
Android (ticket 43): ids validados como UUID antes de sair do aparelho; resposta do servidor só é aceita se bem formada (2 a 4 opções, ids válidos, votos não negativos); códigos de erro do banco passam por lista fixa; sem dado novo guardado no aparelho além do cache já existente. APK debug-signed de teste (não é para a Play).

## Ticket 45 (parte 1) — Firebase/FCM no Android: configuração (18/12/2026)
Só `firebase-messaging` via BoM 35.3.0 (sem Analytics, para coletar o mínimo). `google-services.json` fora do repositório (`apps/android/.gitignore`); o plugin só é aplicado se o arquivo existir. Hashes de 63 componentes novos (androidx, Google Play Services, Firebase, JetBrains) registrados em `verification-metadata.xml` e conferidos um a um por grupo; nenhuma regra de confiança nova. Permissões novas no manifesto mesclado: POST_NOTIFICATIONS, WAKE_LOCK, ACCESS_NETWORK_STATE e c2dm.RECEIVE (esperadas do FCM). Falta: registro do token, tabela e funções no banco, Edge Function de envio (credencial de servidor só nos segredos do Supabase), termos e privacidade citando o Google/Firebase.

## Ticket 45 (parte 2) — Push no Android
- Controle de acesso: `push_aparelho` com RLS e sem grants; só funções `security definer` (`search_path=''`), execute revogado de public/anon. Testado como anônimo, membro, suspenso; IDOR (remover token alheio) coberto.
- Entrada: token validado por regex/tamanho no app, na função SQL e na Edge Function; hosts do FCM fixos (sem SSRF).
- Conteúdo: push só leva "quem fez o quê" e caminho interno validado por allowlist no app; mensagem data-only; toque só abre o app (sem Intent controlado pelo servidor).
- Abuso: 20 registros/h, 5 aparelhos/pessoa, 30 pushes/h.
- Segredos: conta de serviço só em segredo da função; `google-services.json` fora do git.
- Privacidade: sem Analytics, consentimento por aparelho, token removido ao sair da conta e apagado na exclusão (cascata).
- Residual (baixo): terms/privacidade precisam citar Google/Firebase (decisão do dono).

## Ticket 46 — Recuperação de senha pela web (código de 6 dígitos)
- Recusado: trocar a senha só com captcha (sem prova de posse do e-mail = tomada de conta). Adotado: código de 6 dígitos enviado ao e-mail, sessão de 15 min, 2FA exigido se a conta tiver.
- Sem enumeração de contas; troca derruba sessões; sem segredo novo; sem mudança no banco.
- Residual (médio-baixo): 1 milhão de combinações protegidas só pelo limite do Supabase Auth por IP e pela validade do código (configurar OTP expiration = 900). Mitigação futura: limite por e-mail no banco (precisa de migration, a pedido do dono).
- Residual: depende de SMTP próprio e do modelo "Reset Password" com `{{ .Token }}`.
- Android (ticket 46): sessão de recuperação só em memória, sem gravar token; código e senha nunca em log; mensagens de erro fixas (sem texto do servidor); troca derruba todas as sessões; 2FA exigido via verificarMfa antes da troca.

## Ticket 46 (versão final) — troca de senha liberada pelo admin
- Controle de acesso: `senha_codigo` fechada (RLS sem política, sem grants); gerar código só admin com 2FA (aal2), motivo obrigatório, 20/hora, nunca para admin, para si mesmo ou conta não ativa; verificar/concluir só `service_role`. Testado como anônimo, membro, admin aal1/aal2, suspenso (teste SQL em transação revertida na produção, nada sobrou).
- Código: 6 dígitos aleatórios do banco (`gen_random_bytes`), uso único, 30 min, só o hash (preso à pessoa) fica salvo, nunca em auditoria ou log; 5 erros bloqueiam; resposta única para usuário inexistente, sem código, errado, vencido ou bloqueado.
- Risco residual (baixo): quem souber o @usuário de alguém com código ativo pode gastar as 5 tentativas e bloquear o código (o admin gera outro). Chance de acertar por adivinhação: 5 em 1 milhão por código.
- Risco residual: o admin é o elo de confiança (engenharia social). O painel pede confirmar a identidade por outro meio e grava motivo na auditoria.
- A função pública não tem limite por IP (só o limite por código); aceitável pelo teto de 5 tentativas por código.
- Substitui o plano por e-mail (sem SMTP). Android: nada de sessão ou senha salvos; mensagens fixas.

## Ticket 47 — Pedido de troca de senha ao admin, Administração no app, imagens
- Controle de acesso: `senha_pedido` fechada (RLS sem política, sem grants); fila só via `admin_pedidos_senha()` (admin + aal2); `solicitar_troca_senha` é `security definer` com `search_path=''`, execute só para anon/authenticated. Testado como anônimo, membro, suspenso, admin; admin e conta não ativa não geram pedido.
- Sem enumeração: resposta idêntica para @usuário inexistente, inativo, admin ou membro; o app ignora erros do servidor (só rede aparece).
- Abuso: 1 pedido aberto por pessoa; 10/h por origem; 40/h no total; excesso é ignorado em silêncio; atendidos apagados em 7 dias.
- App: toda ação de admin passa por RPC com 2FA no banco; o app valida UUID, motivo (3–300, sem controle), e-mail e formato do token/código; mensagens fixas; código e link não vão para a área de transferência nem para log.
- Residual (baixo): a RPC anônima pode ser chamada direto; o teto de 40/h pode ser esgotado de propósito (só desliga o aviso; o admin ainda libera códigos manualmente).
- Residual (baixo): o limite por origem usa o IP visto pelo PostgREST; no web, as chamadas saem da Vercel e compartilham IPs de saída, então o limite por origem é compartilhado.
- Residual: o admin continua sendo o elo de confiança (engenharia social); a tela pede confirmar a identidade por outro canal.
- Privacidade: o aviso mostra só nome e @usuário (sem e-mail); push sem dado além disso.

## Ticket 48a — Mensagens diretas, banco (migrations 20261218150000/150100/150200, ainda NÃO aplicadas)
- Controle de acesso: 6 tabelas novas (`bloqueio`, `conversa`, `conversa_participante`, `mensagem`, `mensagem_preferencia`, `mensagem_recorte`) fechadas (RLS sem política, sem grants); tudo por RPC `security definer` com `search_path=''`, execute revogado de public/anon e dado só a `authenticated`; chamador validado dentro da função. Testado como anônimo, membro, intruso (IDOR por id de conversa e de mensagem), suspenso, conta removida (teste em transação revertida na produção, nada sobrou).
- Sem enumeração: `iniciar_conversa` e `enviar_mensagem` respondem `conversa_indisponivel` para não mútuo, bloqueado, inexistente ou inativo; `seguir` em quem bloqueou é no-op silencioso; menções ignoram bloqueados sem aviso.
- Abuso: 30 msg/min, 20 conversas novas/24 h (contadas na própria tabela: a janela de `consumir_limite` é limpa a cada hora e não serve para limite diário), 200 conversas/pessoa, 1.000 caracteres sem caracteres de controle, 20 bloqueios/h, 10 denúncias/h; envio idempotente por `id_cliente`.
- Privacidade (LGPD): texto legível no banco e sem criptografia ponta a ponta (dito nos termos/privacidade, versão 2026-12-18); admin não lê conversas; só denúncia gera recorte das últimas 20 mensagens, retido 30 dias (cron horário apaga) e ainda sem leitura pelo admin (ticket 48e, com 2FA e auditoria); exclusão de conta deixa mensagens sem autor para a outra pessoa.
- Residual (médio-baixo): assédio entre mútuos é contido por bloqueio, denúncia e limites, mas não há moderação proativa; conteúdo ilegal só é visto via denúncia.
- Residual (baixo): `admin_listar_denuncias` ainda mostra a bio como trecho para o tipo `mensagem` até o 48e.
- Residual (baixo): polling tem custo proporcional ao número de abas abertas (intervalo adaptativo previsto no 48b).
- Achado corrigido no ticket: limite diário via `consumir_limite` seria ineficaz (janela de 24 h apagada pelo limpador de 1 h); trocado por contagem em `conversa.criada_por`.
- Ordem de publicação: aplicar as 3 migrations (a do enum antes, sozinha) e só depois publicar a web com `VERSAO_DOCUMENTOS` 2026-12-18; a seção de denúncia do teste só roda depois que o enum estiver aplicado de verdade.

## Ticket 48b — Mensagens diretas, web
- Entrada: todas as Server Actions validam formato no servidor (UUID, id inteiro seguro, texto 1–1000 por pontos de código sem caracteres de controle, tempo ISO, motivo de denúncia); permissão, limite e contador ficam no banco. Erros viram motivos fixos (`motivoDoErro`), sem texto interno.
- Saída: texto das mensagens só por React (escapado); sem `dangerouslySetInnerHTML`; citação truncada no banco (100 caracteres) e vazia se a original foi apagada.
- Abuso: envio idempotente por `id_cliente` gerado na tela; sem internet o envio fica desligado; sondagem 3–10 s com a conversa aberta e visível (pausa com a aba escondida), 30 s na lista e no contador.
- Privacidade: “visto” só aparece se os dois mantêm ligado (preferência em Preferências > Mensagens e bloqueios); lista de bloqueados só do próprio.
- Residual (baixo): o botão Mensagem no perfil usa o estado lido na abertura da página (o banco confere de novo ao abrir a conversa).
- Residual (baixo): o perfil de quem bloqueou você continua abrindo (posts ficam visíveis por decisão do ticket 48).

## Ticket 48c — Mensagens diretas, Android
- Controle de acesso: o app não decide nada; só chama as RPCs (`listar_conversas`, `enviar_mensagem` etc.). Botão "Mensagem" no perfil só aparece se os dois se seguem (conveniência; o banco confere ao abrir). Bloquear tem confirmação.
- Entrada: ids de conversa/pessoa validados como UUID e id de mensagem como inteiro positivo antes de sair do aparelho; `p_desde` validado como data ISO; texto 1–1.000 por pontos de código, sem caracteres de controle; respostas decodificadas com serializador tipado e linhas com id/@usuário fora do formato são descartadas.
- Saída: texto das mensagens só em `Text` (nunca HTML nem link); erros viram frases fixas (`LogicaMensagens.erro`), sem texto do servidor; códigos novos só passam pela lista `CODIGOS_DO_BANCO`.
- Abuso/disponibilidade: envio idempotente (id gerado no aparelho, repetir não duplica); mensagem provisória some se falhar; sondagem 3–10 s só com a conversa aberta e o app visível (`EnquantoVisivel`), 30 s na caixa de entrada, 60 s no selo.
- Privacidade: "visto" só aparece se os dois mantêm ligado; lista de bloqueados só do próprio; mensagens não vão para log nem para a área de transferência.
- Residual (baixo): sem push ainda (48d): quem não abre o app só vê a mensagem na próxima abertura.
- Residual (baixo): a tela da conversa não usa proteção contra captura de tela (decisão do ticket 48: texto, sem expiração).
- Residual (baixo): o app mostra o perfil de quem bloqueou você (posts visíveis por decisão do ticket 48).

## Ticket 48d — Mensagens diretas, push e preferência (migration 20261218170000 aplicada e função enviar-push publicada em 18/12/2026; web publicada)
- Controle de acesso: `push_preparar_mensagem` só para `service_role`; gatilho `private.mensagem_push` sem execute para clientes; só conversa direta, destinatário ativo, não silenciado, ainda mútuo (bloqueio corta o push) e com a preferência ligada. Falha do gatilho nunca impede o envio da mensagem (exception swallow).
- Privacidade (LGPD): o push nunca leva o texto ("Fulano enviou uma mensagem"; teste confere que o payload não contém o conteúdo); notificação Android com visibilidade privada; mensagens continuam fora do sino.
- Abuso: mesmo teto de 30 pushes/hora por pessoa dos demais avisos; tag por conversa substitui o aviso anterior no aparelho; limite de 30 mensagens/min já barra rajada na origem.
- Entrada: a Edge Function valida `mensagem` como inteiro seguro positivo (o outro disparo continua exigindo UUID); no Android, o caminho só passa em `/mensagens/<uuid>` e o extra da Intent é conferido como UUID de novo; o acesso real à conversa é decidido pelo banco ao abrir.
- Compatibilidade: a função de 5 parâmetros de `push_definir_preferencias` foi mantida durante a publicação (a web nova usa a de 6). Ordem: aplicar a migration, publicar a função `enviar-push`, depois a web.
- Residual (baixo): no Android a preferência "Conversas" só se altera pela web (o app tem apenas liga/desliga geral de avisos); o app respeita a escolha feita na web.
- Residual (baixo): tocar no aviso com a sessão expirada abre o login e a conversa pedida é descartada.
- Verificado: `push_mensagens.test.sql` rodou em transação revertida (TESTES_OK_REVERTIDO) antes de aplicar; advisors de segurança sem achado novo.

## Ticket 48e — Fila de denúncias de mensagens para o admin (migrations 20261218180000 e 20261218180100, ainda NÃO aplicadas)
- Controle de acesso (1): `admin_ver_recorte_mensagem` e as versões novas de `admin_listar_denuncias`/`admin_resolver_denuncia` chamam `private.exigir_admin()` dentro da função (admin ativo + 2FA aal2); execute revogado de public/anon. Testado como membro, anônimo e admin sem aal2 (todos barrados), e admin aal2 (lê).
- Privacidade (8): a lista NÃO traz o texto da mensagem (só autor, motivo e se o recorte ainda existe); o conteúdo só sai pela leitura explícita do recorte, que grava `mensagem_recorte_visualizado_admin` em `log_auditoria` ANTES de devolver (9). O admin só alcança o recorte de uma denúncia (até 20 mensagens, 30 dias), nunca a conversa inteira.
- Retenção: denúncia improcedente apaga o recorte na hora; procedente mantém até vencer os 30 dias; o cron horário apaga os vencidos. Termo e aviso de privacidade já citavam recorte de 20 mensagens/30 dias; agora também citam Instants (versão 2026-12-19, migration de documentos).
- Moderação: para mensagem, "remover conteúdo" apaga a mensagem denunciada para todos (marca "mensagem apagada"); suspender autor continua valendo; ação inválida é recusada no banco.
- Saída (3): web e app mostram o texto como texto puro (React escapa; Compose Text), limitado a 20 mensagens de 1.000 caracteres; ids validados como UUID antes de ir à rede; erros com frases fixas.
- Residual (baixo): o admin lê o recorte quantas vezes quiser; cada leitura fica auditada, mas não há limite por hora.
- Residual (baixo): se a denúncia for resolvida como procedente "sem ação" e o recorte vencer, só resta o registro da denúncia (sem o conteúdo).
- Ordem ao publicar: aplicar as duas migrations, rodar advisors, depois a web (a tela de cadastro envia a versão 2026-12-19).

## Nova conversa e login v3 (22/12/2026)

- **Banco (aplicado na produção a pedido do dono)**: `public.listar_contatos_mutuos(p_busca, p_limite)`. `security definer`, `search_path = ''`, valida `auth.uid()` e `membro_ativo()`, `execute` revogado de public/anon e liberado só a `authenticated`. Mesma regra de `sao_mutuos` (seguimento nos dois sentidos, ambos ativos, sem bloqueio). Busca por `strpos(lower(...))` (sem LIKE, sem curinga), termo limitado a 80 caracteres, teto de 100 linhas. Não vaza nada que a pessoa já não saiba (só quem ela segue e que a segue). Teste: `supabase/tests/contatos_mutuos.test.sql`, rodado na produção em transação revertida (`TESTES_OK_REVERTIDO`), sem sobras (schema `teste`, usuários e convites `@teste.invalid` = 0). Advisors: único item novo é o WARN esperado de `authenticated_security_definer_function_executable` (intencional, igual às demais RPCs); sem item de performance novo. Proteção contra senha vazada continua pendente (só no painel, plano Pro).
- **Web**: ação do servidor valida tipo/tamanho/controle do termo; `iniciarConversa` continua sendo a barreira (o banco recusa quem não é mútuo). Login: autenticação intacta (mesma ação `entrar`), `autocomplete` username/current-password preservados, erro genérico do servidor, validação de campo só de conforto no cliente.
- **Android**: nenhuma permissão, dependência ou configuração de assinatura nova; busca de contatos só pela RPC acima; o termo digitado na lista de conversas é filtrado no aparelho e não é salvo. Login: senha continua em campo seguro, fora do estado salvo.

## Perfil v1.0 (22/12/2026)

- Escopo: só web. Nenhuma migration, tabela ou função nova; nenhuma permissão nova. Quem vê "Editar perfil" vs. Seguir/Mensagem/Bloquear/Denunciar é decidido no servidor (`perfil.ehEu`, relação mútua); cada ação continua sendo validada pelo banco.
- Verificado: 1 total de publicações vem de `post` pela mesma RLS do feed (nada a mais que a pessoa já via); a flag `temFoto` sai do servidor como boolean (o caminho do arquivo não vai ao cliente); a prévia de conexões usa `listar_seguidores` (mesma regra das listas completas) e some se a consulta falhar. 3 todo texto de usuário segue como nó React, sem HTML bruto; o redirecionamento depois de trocar o @usuario é só para `/u/<usuario>` (caminho interno, valor normalizado e codificado). 5 filtro "Mídias" busca no máximo 5 páginas automáticas por troca de aba (teto de custo). 6 só tokens, sem origem nova na CSP.
- Reaproveitado sem alteração de regra: `salvarPerfil`, `enviarFoto` e `removerFoto` (limites, troca de @usuario a cada 30 dias e processamento da imagem continuam no servidor/banco).

## Perfil v1.0 no Android 0.5.8 (22/12/2026)

- Sem migration nem função nova. O total de publicações é uma contagem a mais (`Content-Range`) em `post` pelo `autor_id`, com a mesma RLS do feed; só para exibir. Testes de `PessoasTest` ajustados (fila de respostas e contagem de requisições).
- Verificado: 2 nenhuma sessão, senha ou segredo tocados; 3 bio e textos continuam como texto puro; "Editar perfil" só aparece quando `ehEu` (o banco confere cada alteração nas Preferências); 5 filtro Mídias busca no máximo 5 páginas automáticas por troca; 6 nenhuma permissão, dependência, assinatura ou URL nova (aapt2 conferido). A grade carrega só a miniatura (540 px) pelo mesmo `CarregadorImagens`; nada de Instants é pré-carregado.

## Instants v1.0 (layout novo, web) (22/12/2026)
Escopo: só interface (central `/instants`, fluxo `/instants/novo`, confirmação e visualização `/instants/ver/[id]`); nenhuma migration, função, política ou segredo novo. Variante de layout `largo` (compartilhada com o Perfil) sem painel lateral.
Verificado (checklist CLAUDE.md):
1. Controle de acesso: contratos de `dados.ts`/`acoes.ts` e RPCs inalterados; permissão, limite, 24 h, mútuos, idempotência e moderação continuam só no banco. A página `ver/[id]` só consulta a caixa (não consome); `abrirInstant` só roda no clique de "Abrir Instant".
3. Entrada/saída: nenhum `dangerouslySetInnerHTML`; legenda segue em campo de linha única (o servidor rejeita caracteres de controle, inclusive quebra de linha); `BotaoSilenciar` agora pede confirmação.
4. Mídia: a central e o cartão de confirmação não têm foto, miniatura nem legenda de Instant recebido (a lista `recebidos` nem traz esses campos); links com `prefetch={false}`; imagem aberta é baixada com `cache: "no-store"`, `credentials: "omit"`, `referrerPolicy: "no-referrer"`, exibida por Blob URL revogada ao sair da tela; sem download, compartilhamento, reabertura nem temporizador de fechamento.
5. Abuso: envio desabilita controles e usa a mesma chave de idempotência na repetição da mesma foto; sucesso só depois da confirmação do servidor com a contagem real.
6. Cabeçalhos: `Permissions-Policy: camera=(self)` continua só em `/instants/novo` (a regra é por rota, não pelo layout).
Estado de erro ≠ vazio: cada coluna da central mostra erro com nova tentativa quando a consulta falha.
Residual (já conhecido): captura de tela não é bloqueável na web; a tela não promete isso.

## Instants v1.0 no Android 0.5.9 (22/12/2026)
Escopo: só interface (central, confirmação, envio em etapas, visualização) + chamada de leitura à RPC já existente `instant_destinatarios_do_autor` (o banco só devolve ao autor). Sem migration, permissão, dependência ou analytics novos.
Verificado: 1 sem acesso novo (RPC já usada pela web, autor-only); 4 `FLAG_SECURE` mantido na visualização, sem miniatura/prefetch de mídia de Instant, só o id da confirmação vai ao estado salvo (nunca mídia), imagem só em memória; 5 mesma chave de envio ao repetir a mesma foto, sucesso só com a contagem real do servidor, controles bloqueados durante o envio; "Silenciar" da central pede confirmação.
Diferença consciente: o gerenciamento de silenciados continua em Preferências (a central só aponta para lá).
Residual: captura de tela só é bloqueada na visualização (`FLAG_SECURE`); câmera é a do sistema (regra de interface, não prova de origem).

## Agenda Diária 49a + 49d (web) (22/12/2026)
Escopo: migrations `20261222110000_agenda_enum` e `20261222110100_agenda` (tabelas `agenda_editor`, `agenda_edicao`, `agenda_item`, `agenda_bloco`, `agenda_quiz`, `agenda_quiz_gabarito`, `agenda_quiz_resposta`, `agenda_placar`; funções `agenda_*`; coluna `notificacao.agenda_id`; limpeza diária de 30 dias), telas de leitura `/agenda`, `/agenda/[id]`, editor `/agenda/editor`, admin `/admin/agenda`, cartão no feed, aviso no sino, placar no próprio perfil.
Verificado (checklist CLAUDE.md):
1. Controle de acesso: as 8 tabelas com RLS ligada, sem política e sem `grant` a anon/authenticated (acesso só por funções `security definer`, `search_path=''`, `execute` só a `authenticated`). Testado (`supabase/tests/agenda.test.sql`) como anônimo, membro, editor, admin sem/com 2FA (aal1/aal2), suspenso e revogado; rascunho invisível a membro (IDOR); gabarito e explicação só depois de responder (teste de mutação confirmou que o teste pega vazamento); uma resposta por pessoa (chave primária); placar recalculado na substituição.
2. Sessão: nenhuma mudança de autenticação. Editor/admin exigem 2FA (aal2) para administrar; editor concedido por admin e auditado.
3. Entrada/saída: validação no banco (tamanhos, caracteres de controle e marcas bidirecionais, formas dos blocos, links só `https://nucleo.grupocriar.com.br/...`, limite de 250 KB, 60 blocos, 120 itens); o servidor web revalida (`parseEdicao`, `linkValido`); todo texto é nó React, sem `dangerouslySetInnerHTML`; links externos com `target=_blank rel="noopener noreferrer"`; link inválido é descartado e contado, não gravado.
5. Abuso: resposta de quiz 20/min; rascunhos ≤ 20 por editor; ≤ 12 edições por data; listas limitadas (90); todas paginadas/indexadas.
6. Gabarito nunca vai ao HTML, ao cache nem ao payload antes da resposta; sem segredo novo; sem origem nova na CSP.
8. LGPD: resposta guardada por até 30 dias; placar (dois números) até a exclusão da conta; anonimização apaga respostas, placar e papel de editor (trigger testado); o texto de privacidade foi atualizado. Placar só aparece para a própria pessoa (sem ranking).
9. Auditoria: `agenda_publicada`, `agenda_substituida`, `agenda_excluida`, `agenda_editor_concedido`, `agenda_editor_revogado` em `log_auditoria`.
Residuais (não são brechas abertas, são partes ainda não construídas): sem arquivo original/fotos da Especial (49c/49e), logo sem Storage novo; sem push da Agenda (o gatilho de push não cobre o tipo `agenda`); o app Android (49f) ainda não lê a Agenda (ele ignora o tipo novo no sino por fallback de texto).

## Agenda — leitura automática do PDF, 49b (22/12/2026)
Escopo: `apps/web/src/features/agenda/pdf/*`, Server Action `lerPdfEdicao`, upload em `NovaEdicao`, migration `20261222130000_agenda_leitura_pdf` (ainda não aplicada na produção), dependência `unpdf` 3.1.0. Sem IA, sem OCR, sem chave, sem rede, sem Storage: o PDF é lido em memória e descartado.
Verificado (checklist CLAUDE.md):
1. Controle de acesso: a leitura só roda depois de `agenda_reservar_leitura_pdf` (security definer, `search_path=''`, `execute` só a `authenticated`, chama `agenda_exigir_editor`); testada como anônimo, membro, editor, admin e suspenso; 11ª leitura na mesma hora recusada; auditada sem nome de arquivo nem conteúdo. O rascunho nasce pelas funções de 49a (mesmas permissões, limites e validação do banco); a leitura nunca publica nem decide permissão.
3. Entrada: no servidor, tamanho (≤ 4 MB, conferido também antes de ler os bytes), assinatura `%PDF-`, 12 páginas no máximo, recusa de `/Encrypt`, `/JavaScript`, `/JS`, `/Launch`, `/OpenAction`, `/AA`, `/EmbeddedFile(s)`, `/RichMedia`, `/XFA`, `/SubmitForm`, `/ImportData`, `/GoToR`, `/GoToE` (nomes decodificados de `#xx`, fora dos corpos de stream; varredura linear, sem expressão regular quadrática) e, pelo próprio leitor, JavaScript/ações/anexos/OpenAction escondidos em objetos comprimidos e XFA. Tetos de operações, trechos, retângulos e links por página; tempo máximo de 10 s. Todo texto do PDF é dado: caracteres de controle e marcas bidirecionais removidos, texto cortado nos limites do banco com alerta, nenhum HTML; links só do Núcleo (`linkValido`) e depois o banco confere de novo. Erros devolvem só um código/mensagem curta; a causa interna só vai ao log do servidor, sem nome de arquivo nem conteúdo.
5. Abuso: 10 leituras por hora por editor (consumida antes de ler, inclusive em arquivo inválido), arquivo ≤ 4 MB, rascunhos/edições por dia limitados pelo banco.
6. Segredos: nenhum segredo novo; sem origem nova na CSP; sem `NEXT_PUBLIC_*` novo.
7. Dependências: `unpdf` 3.1.0 fixo no lockfile (traz `pdf.js` embutido, sem binário nativo); `npm audit --omit=dev`: 0 vulnerabilidades.
8. LGPD: o PDF e o nome do arquivo não são gravados; a auditoria guarda só o tamanho.
9. Auditoria: `agenda_pdf_lido` (ator, tamanho).
Residuais: (a) o leitor de PDF roda no mesmo processo do servidor web; um PDF malicioso pode gastar CPU até o teto de 10 s/12 páginas/4 MB (mitigação: só editor/admin e 10 por hora; isolamento em processo separado só se o uso crescer); (b) a varredura de bytes é defesa em profundidade (um PDF pode esconder nomes em objetos comprimidos; o leitor não executa JavaScript de qualquer forma e a checagem pelo próprio pdf.js cobre esse caso); (c) o conteúdo lido pode ter erros de hífen/ordem: por isso o resultado sempre abre numa conferência com alertas e nada vai ao ar antes do editor publicar.


## Eventos da empresa, 50a + 50b + 50c (22/12/2026)
Escopo: migrations `20261222140000_eventos_enum` e `20261222140100_eventos` (tabelas `evento_organizador`, `evento`, `evento_lembrete`, `evento_aviso`; colunas `post.evento_id`, `notificacao.evento_id`, `push_preferencia.evento`; funções `evento_*`; `feed_posts`/`posts_novos`/`listar_notificacoes` recriadas; jobs `eventos-avisos` e `eventos-limpar`), telas `/eventos`, `/eventos/[id]`, `/eventos/novo`, `/eventos/[id]/editar`, `/eventos/[id]/ics`, `/admin/eventos`, cartão no feed, aviso no sino e preferência de push. Edge Function de push sem alteração (genérica).
Verificado (checklist CLAUDE.md):
1. Controle de acesso: 4 tabelas novas com RLS; `evento_organizador` e `evento_aviso` fechadas; `evento` com política de leitura só para membro ativo e `grant` de colunas (sem `criado_por`, `cancelado_por`, `total_lembretes`, `mudanca_em`, `aviso_mudanca_em`); `evento_lembrete` só lê a própria linha. Escrita só por funções `security definer` (`search_path=''`, `execute` revogado de `public`/`anon`; privadas revogadas até de `authenticated`, exceto `evento_instante`, pura e sem dado). Testes (`supabase/tests/eventos.test.sql`) como anônimo, membro, suspenso, organizador, outro organizador (IDOR em editar/cancelar), admin sem 2FA (aal1) e com 2FA (aal2). Ninguém vê quem marcou lembrete. Post do evento protegido contra edição/remoção pelo autor.
2. Sessão: sem mudança. Concessão de organizador exige admin com 2FA; revogação e anonimização da conta removem a permissão e os lembretes.
3. Entrada/saída: validação no banco (título 3–120, local 2–120, descrição ≤ 2000, controles e marcas bidirecionais recusados, link só `https` sem credenciais, duração ≤ 30 dias, início ≤ 2 anos) e de novo no servidor web (`validarForm`, `lerForm`, parsers); todo texto é nó React; link externo com `rel="noopener noreferrer nofollow"`; `.ics` com escape RFC 5545 e proteção contra injeção de linha (testado).
4. Mídia: a capa passa pelo mesmo `processarImagem` dos posts (tipo real, reencode WebP, sem EXIF), balde privado, URL assinada de 1 h, caminho gerado pelo servidor e conferido no banco (`^<uid>/<post>/[0-3].(webp|jpg)$`, objeto existente de 1 B a 5 MB, dimensões ≤ 1600).
5. Abuso: 10 eventos por dia por organizador (trava com advisory lock), 200 lembretes ativos por pessoa, 60 mudanças de lembrete por hora, aviso de alteração no máximo 1 a cada 30 min por evento, disparo idempotente, listas limitadas e indexadas.
6. Segredos/config: nenhum segredo novo, nenhuma origem nova na CSP, nenhum `NEXT_PUBLIC_*` novo; erros do servidor viram frases fixas; `.ics` com `Cache-Control: private, no-store` e `nosniff`.
7. Dependências: nenhuma nova; `npm audit --omit=dev`: 0 vulnerabilidades.
8. LGPD: lembrete guardado só até o fim do evento (retenção de 30 dias; cancelado, 7); só o total é público; anonimização apaga lembretes e permissão; termo de privacidade atualizado.
9. Auditoria: `evento_criado`, `evento_editado`, `evento_cancelado`, `evento_removido`, `evento_organizador_concedido`, `evento_organizador_revogado`.
Residuais: (a) trocar a capa deixa o arquivo antigo órfão no Storage até a limpeza de órfãos existente; (b) o push de eventos não foi testado em aparelho real (a web e o Android antigo mostram o aviso como texto; o Android 50d ainda não existe); (c) o texto do aviso inclui o título e o local do evento, que não são sigilosos por desenho (evento é visível a todos os membros).


## Eventos no Android, 50d (22/12/2026, app 0.6.0 código 17)
Escopo: `rede/ModelosEventos.kt`, `eventos/LogicaEventos.kt`, `ui/TelaEventos.kt`, `ui/TelaDetalheEvento.kt`, `ui/TelaFormEvento.kt`, chamadas `evento_*` em `SupabaseApi`, cartão do evento em `CartaoPost`, aba Organizadores na Administração, aviso (`DestinoNotificacao.Evento`) e push `/eventos/<uuid>`. Sem migration, sem função nova, sem segredo, sem dependência e sem permissão de Android novos.
Verificado (checklist CLAUDE.md):
1. Controle de acesso: o app não decide nada; permissão (organizador/admin), limites (10 eventos por dia, 200 lembretes, 60 mudanças por hora), horários dos lembretes e total vêm das funções já testadas em produção (50a). "Novo evento" só aparece se `evento_sou_organizador`; "Remover" só para admin; o banco recusa de novo. IDs de evento e perfil conferidos como UUID antes de qualquer chamada (testado sem ir à rede).
3. Entrada/saída: validação no cliente espelha o banco (só para não mandar lixo); `evento_criar` e `evento_editar` sempre enviam todos os parâmetros, com `null` explícito (corrige na origem o erro 404 que aconteceu na web); texto sempre como texto puro; link só https sem usuário@, conferido na resposta e antes de abrir, aberto por intent no navegador (nunca WebView); calendário por `ACTION_INSERT` (sem permissão; a pessoa confirma no app de calendário).
4. Mídia: a capa passa pelo mesmo processador dos posts (WebP, ≤ 1600 px, sem EXIF); sobe para `<uid>/<post>/<k>.webp` com `x-upsert: false` e nome gerado no app a partir do id da sessão; se o banco recusa, o arquivo é apagado; na edição, nunca reaproveita o nome da capa em uso.
5. Abuso: os limites são do banco; o app mostra frases fixas e não repete automaticamente.
6. Segredos/config: nada novo; mensagens de erro são frases fixas (`Mensagens.deEvento`), nunca texto do servidor; push só abre destino com UUID conferido (`ValidacaoPush.evento`), caminhos fora do formato são descartados.
7. Dependências: nenhuma nova.
8. LGPD: o app não guarda evento nem lembrete no aparelho (só o cartão do feed, que já fica na cópia local do feed); só o total aparece, nunca quem ligou lembrete.
9. Auditoria: ações administrativas e de organizador já são registradas pelas funções do banco.
Residuais: (a) trocar a capa deixa o arquivo antigo órfão no Storage até a limpeza de órfãos (igual à web); (b) versões antigas do app mostram o post do evento como texto de reserva e o aviso como texto simples; (c) falta testar push e calendário em aparelho real.


## Aviso da Agenda no feed e aba Organizadores, ticket 52 (23/12/2026)
Escopo: migration `20261223100000_agenda_aviso_feed.sql` (coluna `post.agenda_id`, gatilho, `private.agenda_aviso`, `private.agenda_criar_aviso`, `agenda_publicar`, `feed_posts`, `posts_novos`, `moderar_remover_post`), web (`CartaoAvisoAgenda`, `aviso.ts`, `/admin/organizadores`, 2FA) e Android (`CartaoAvisoAgenda`, `AgendaAvisoTest`, aba Organizadores). **Migration ainda não aplicada na produção.**
Verificado (checklist CLAUDE.md):
1. Controle de acesso: o aviso só é visível a membro ativo e só para edição publicada e não expirada; no Geral só enquanto a data não passou. `private.agenda_criar_aviso` sem `execute` para ninguém além do dono (chamada só por `agenda_publicar`); `private.agenda_aviso` só `authenticated`, valida o chamador dentro. Gatilho `post_agenda_protegido` impede mudar texto, autor, remoção e `agenda_id` (inclusive por `editar_post` e `remover_post`). Teste SQL cobre anônimo, membro, suspenso, editor e admin, sem IDOR (id de edição de rascunho ou expirada não vaza). Permissões de organizador e de editor continuam só com admin em aal2; o app e a web não decidem nada.
2. Sessão: sem mudança.
3. Entrada/saída: nenhum campo novo digitado pelo usuário no aviso (texto montado no banco a partir de título já validado); web e app mostram só texto puro (`parseAvisoAgenda` valida uuid, tipo, data e título; nada de `dangerouslySetInnerHTML`); o app só monta o endereço com UUID válido e site https (testado contra `../admin`, `?x=1`, `javascript:`, http). Consultas parametrizadas; @usuário do conceder validado antes de ir ao banco.
4. Mídia: sem mudança.
5. Abuso: um aviso por edição (índice único em `agenda_id`), criado só na publicação, que já tem limite por editor; `feed_posts` continua paginada e com índice.
6. Segredos/config: nada novo (sem `NEXT_PUBLIC_*`, sem origem nova na CSP).
7. Dependências: nenhuma nova.
8. LGPD: nenhum dado pessoal novo; o aviso não mostra autor; excluir a edição apaga o post, curtidas e comentários (cascata); anonimização não é afetada.
9. Auditoria: remoção do aviso por admin grava `post_removido_admin` (`via: aviso_agenda`); concessões e revogações seguem `evento_organizador_*` e `agenda_editor_*`.
Residuais: (a) versões antigas do app mostram o aviso como post comum de texto, com o editor como autor; (b) o aviso não tem "Denunciar" (só o administrador remove, pela moderação); (c) o Android abre a Agenda no navegador até existir a tela do app (49f); (d) o login não é afetado.


## Temas festivos, 51b + 51c (23/12/2026)
Checklist verificado:
1. Controle de acesso: tabelas `festivo_desligado`/`festivo_extra` com RLS e sem política nem privilégio; leitura só por `festivo_excecoes()` (membro ativo; suspenso e anônimo negados) e escrita só por funções `security definer` com `set search_path = ''`, `eh_admin()` (aal2), `execute` revogado de `public`/`anon`. Testado como anônimo, membro, suspenso, admin sem 2FA e admin com 2FA.
3. Entrada e saída: servidor valida paleta (lista fechada), datas, nome ≤ 40 e saudação ≤ 60 em uma linha, sem `<` `>`, sem controle/inversão de leitura; saudação é renderizada como texto React (sem `dangerouslySetInnerHTML`); `data-festivo` só recebe ids aprovados (exceção malformada é ignorada).
5. Abuso: no máximo 24 extras vigentes, janela ≤ 14 dias, início ≥ hoje e ≤ 1 ano, 40 ações admin por minuto.
6. Configuração: nada de segredo; a arte em `data:` URI cabe na CSP existente (`img-src data:`); a prévia `/temas-previa` fica atrás do mesmo portão das outras (404 em produção).
7. Dependências: nenhuma nova; `npm audit --omit=dev` sem vulnerabilidades.
8. Privacidade: nada pessoal; preferência e dispensa só no aparelho; o `setor` nunca vira regra.
9. Auditoria: `festivo_desligado`, `festivo_religado`, `festivo_extra_criado`, `festivo_extra_removido` em `log_auditoria`.
Residual (baixa): o login só segue o calendário do código, então "desligar" do admin não afeta a tela de login (decisão do dono).

### 51d, Android (23/12/2026)
- Entrada: exceções do banco são lidas com validação estrita (UUID, paleta da lista fechada, datas ISO, nome ≤ 40, saudação ≤ 60; lixo é descartado) e o JSON guardado no aparelho é limitado a 20 mil caracteres; a saudação é desenhada como texto (nada de HTML).
- Admin: o app só chama `admin_festivo_*` (o banco confere 2FA, limites e audita); nomes de data e paleta passam por regex antes do RPC. Nada pessoal é guardado (preferência e dispensa ficam em SharedPreferences "aparencia", fora do backup).
- Resíduo (baixo): a tela de acesso do app só segue o calendário do código (decisão do dono).

## Efeitos decorativos dos temas, 51e (23/12/2026)
Checklist verificado: sem entrada de usuário nova, sem tabela nem função nova, sem segredo.
1. Controle de acesso: nada novo (sem banco). 3. Entrada/saída: a arte vem de constantes geradas (`packages/design-tokens`), nunca de dado do usuário; as máscaras CSS são `data:` URI de SVG de caminhos fixos; sem `dangerouslySetInnerHTML`. 5. Disponibilidade: só uma animação finita (2 × 1.050 ms) e nenhuma em loop novo; "Remover animações" desliga tudo. 6. Configuração: a rota de prévia com iframes só existe em dev ou `PREVIEW_UI=1`; em produção continuam `X-Frame-Options: DENY` e `frame-ancestors 'none'` (a exceção `SAMEORIGIN`/`'self'` vale só para `/temas-previa/painel` e só quando a prévia está ligada). 7. Dependências: nenhuma nova; `npm audit --omit=dev` sem vulnerabilidades. 8. LGPD: preferências só no aparelho, sem dado pessoal.

## Boletim de novidades, 53 (23/12/2026)
Checklist verificado:
1. Controle de acesso: duas tabelas fechadas (RLS, sem política, sem privilégio) testadas como anônimo, membro, suspenso e admin; `boletim_pendente`/`boletim_marcar_lido` `security definer set search_path = ''`, validam `membro_ativo()` dentro da função, `execute` revogado de `public`/`anon`; itens de `publico = 'admin'` nunca saem para membro (teste confere o texto na resposta); sem IDOR: o id só marca leitura da própria pessoa e a função ignora perfil informado pelo cliente.
2. Sessão: usa a sessão existente; sem rota pública.
3. Entrada/saída: formato conferido no banco (checks e `private.boletim_itens_ok`: sem `<`, `>` nem controle, tamanhos fixos) e de novo no servidor web e no app (validação estrita); texto renderizado como texto puro.
5. Abuso: marcar lido tem limite de 30/min; `boletim_pendente` olha no máximo 5 boletins; índices nas FKs.
6. Configuração: nada de segredo; erro sem detalhe interno (a falha só esconde o popup).
7. Dependências: nenhuma nova. 8. LGPD: guarda só (perfil, boletim, data); cascata ao excluir a pessoa (testada). 9. Auditoria: publicação registra `boletim_publicado` em `log_auditoria`.
Residual (baixa): o cadastro é manual pela equipe no deploy (sem tela de admin); quem pular o registro não gera popup.

## Endereço do evento, 54 (23/12/2026)
Checklist verificado:
1. Controle de acesso: coluna nova com `grant select` só a `authenticated`; escrita apenas por `evento_criar`/`evento_editar` (`security definer`, `set search_path = ''`, `execute` revogado de `public`/`anon`, validação de organizador/gestor dentro da função). Testado: membro lê, UPDATE direto negado, não gestor recebe `sem_permissao`. `private.evento_campos` sem execute para clientes.
3. Entrada e saída: validado no banco (5..200, uma linha, sem controle/bidi), no servidor web e no app; renderizado como texto (sem `dangerouslySetInnerHTML`). O link do mapa é montado no cliente com `encodeURIComponent`/`URLEncoder` sobre domínio fixo (sem open redirect nem injeção de parâmetro); `rel="noopener noreferrer nofollow"`; app usa `geo:` com o texto codificado e cai para https.
5. Abuso: limites existentes de criar/editar eventos valem; tamanho máximo 200.
6. Configuração: sem segredo, sem chave de mapa, sem recurso de terceiro carregado (CSP inalterada; só link de saída).
7. Dependências: nenhuma nova; `npm audit --omit=dev` sem vulnerabilidades.
8. LGPD: endereço de evento é dado do evento, não pessoal; só o organizador o informa. Orientar para não usar endereço residencial (texto de ajuda no formulário é sobre o formato).
9. Auditoria: `evento_editado` registra `endereco` em `campos`.
Residual (baixa): o link abre o Google Maps, que recebe o endereço digitado (decisão do dono: sem API própria).

## Eventos por qualquer membro, 55 (23/12/2026)
Checklist verificado:
1. Controle de acesso: a permissão e os tetos são conferidos dentro de `evento_criar` (`security definer`, `search_path` vazio, execute só para `authenticated`); testado como anônimo (negado), suspenso (negado), membro, organizador e admin; gerir é só criador ou admin com 2FA (outro membro recebe `sem_permissao`); sem IDOR (ids do post/evento validados no banco).
5. Abuso/disponibilidade: 1 por dia e 2 ativos para membro comum, 10 por dia para organizador/admin, lock por pessoa (sem furar o teto com requisições simultâneas), limite de ritmo existente (20/h); cancelados contam no limite diário. Risco residual (média-baixa): 300 membros × 1 evento/dia podem encher o feed Geral; mitigação já existente: o admin cancela/remove com auditoria e o evento sai do feed quando termina.
9. Auditoria: `evento_criado` marca se o autor era organizador.

## Convite por link, 56 (23/12/2026)
Checklist verificado:
1. Controle de acesso: só admin com 2FA gera, lista, revoga e reemite (testado como anônimo, membro, admin sem 2FA); tabela `convite` fechada para clientes (membro recebe `permission denied`); e-mail de quem usou fica só no painel do admin.
2. Autenticação: token aleatório de 256 bits com só o hash guardado, uso único, 7 dias, resposta neutra para inválido/usado/expirado/revogado, limite de 20 convites por dia, confirmação de e-mail pelo Auth; e-mail digitado duas vezes na web; sem enumeração (o Auth devolve resposta igual para e-mail já cadastrado e a mensagem de erro do cadastro é genérica); `proxima` e redirecionamentos inalterados.
3. Entrada: formato do e-mail conferido no banco, no servidor web e no gatilho; `p_email` normalizado; sem SQL montado por texto.
8. LGPD: e-mail é coletado pela própria pessoa, só visível ao admin; nada novo em log.
9. Auditoria: `convite_criado` registra `por_link`; `cadastro_concluido` já existente.
Riscos residuais: (média) quem tiver o link antes da pessoa convidada pode se cadastrar com qualquer e-mail (o link é de uso único e expira em 7 dias; o admin vê o e-mail de quem usou e pode suspender/desativar); (baixa) erro de digitação do e-mail queima o link (por isso a confirmação do e-mail digitado; o admin reemite).

## Login por e-mail ou @usuário, 58 (23/12/2026)
Checklist verificado:
1. Controle de acesso: `email_do_login` é `security definer` com `search_path` vazio, `execute` revogado de `public` e liberado a `anon`/`authenticated` (necessário antes do login); `private.login_tentativa` com RLS e sem grants; anônimo e membro não leem a tabela nem `auth.users` (testado).
2. Autenticação: o e-mail só sai para quem acerta a senha da própria conta (sem enumeração de e-mails nem de usuários: inexistente, senha errada e bloqueio devolvem nulo; hash fictício iguala o tempo); limite de 10 erros por @usuário em 15 min; 2FA, confirmação de e-mail e revogação de sessão seguem pelo Auth.
3. Entrada: `p_usuario` validado por regex (3 a 30 caracteres) e `p_senha` até 200; consultas parametrizadas; sem SQL montado por texto.
6. Segredos: nenhum segredo novo; senha não vai para URL; mensagem de erro única.
8. LGPD: o e-mail continua sem exposição a terceiros.
Riscos residuais:
- (média-baixa) A função é um oráculo de senha que ignora os limites do próprio Auth: mitigado por 10 erros por @usuário em 15 min (por conta, não por origem). Um atacante distribuído pode chutar 10 senhas a cada 15 min por conta; o login por e-mail e o Auth têm limites próprios.
- (baixa) Bloqueio por usuário permite a um atacante impedir o login por @usuário de uma vítima (15 min por rodada); a vítima ainda entra pelo e-mail.
- (baixa) A senha trafega para o Postgres como argumento da função (TLS); evitar ligar `log_statement`/`log_min_duration_statement` com parâmetros no projeto.
- (info) Sem registro na auditoria das tentativas (para não encher o log).

## Editar comentário, 60 (23/12/2026)
Checklist verificado:
1. Controle de acesso: `editar_comentario` é `security definer` com `search_path` vazio, `execute` revogado de `public`/`anon` e liberado a `authenticated`; valida o chamador dentro da função (membro ativo, autor, post visível); testado como anônimo, outro membro, autor do post, suspenso e o próprio autor; sem IDOR (mesmo erro para inexistente, alheio e removido); tabelas de menção/aviso continuam fechadas aos clientes (`permission denied`).
3. Entrada: texto normalizado e validado no banco (1–500, sem controle); web valida o formato do id e o tamanho; texto exibido sempre como texto (React escapa), sem `dangerouslySetInnerHTML`; RPC parametrizada.
5. Abuso: 10 edições/minuto, janela de 30 min, teto de 5 menções por comentário e 30 por dia (edição não burla); `select ... for update` evita corrida entre edição e remoção.
8. LGPD: nada novo coletado; a edição sobrescreve o texto (sem histórico guardado).
9. Auditoria: sem ação administrativa envolvida (n/a).
Riscos residuais: (baixa) a edição pode trocar o sentido de um comentário já respondido/curtido, dentro dos 30 minutos (o rótulo "editado" é público); (baixa) o aviso de menção já enviado não é retirado se a marcação for removida na edição.

## Menções entre mútuos e @todos do admin, 61 (23/12/2026)
Checklist verificado:
1. Controle de acesso: `registrar_mencoes`, `registrar_mencoes_comentario` e `sugerir_mencoes` seguem `security definer` com `search_path` vazio e sem acesso direto de clientes; o poder do admin vem de `private.eh_admin()` (admin ativo com 2FA) e só quando o autor é o próprio `auth.uid()` (chamada de servidor/trigger nunca ganha poder de admin); testado como anônimo, membro comum, admin com e sem 2FA, suspenso e bloqueado.
3. Entrada: `@todos` e `@todas` viraram nomes reservados (ninguém pode se chamar assim); texto continua só texto.
5. Abuso: `@todos` limitado a 3 por 24 h por admin (contagem em `log_auditoria`), recusa desfaz o post/comentário inteiro; menções comuns seguem 5 por publicação e 30 por dia.
8. LGPD: menção a não mútuo é ignorada em silêncio (sem enumeração de quem existe ou segue quem).
9. Auditoria: cada uso de `@todos` grava `mencao_todos` com o nº de destinatários.
Achado: `private.consumir_limite` apaga janelas com mais de 1 hora, então limites diários não podem usá-la (por isso `@todos` conta no log de auditoria). Outros limites diários que dependam dela devem ser revistos.
Riscos residuais: (média-baixa) uma conta de admin comprometida (com 2FA) pode notificar todos até 3 vezes por dia; mitigado pelo limite, pela auditoria e pelo 2FA; (baixa) o aviso de `@todos` usa o mesmo push de menção e respeita a preferência "Menções".

## "Ver agora" dos temas, 62 (23/12/2026)
Sem alteração de código de produção: o correto já estava no commit do ticket 57, ainda não publicado. Teste de regressão adicionado; checklist n/a (nenhuma entrada, tabela ou segredo novo).

## Conversas animado, 63 (23/12/2026)
Só apresentação (CSS e Compose); nenhuma tabela, função, entrada ou segredo novo. Checklist n/a. O contador continua vindo do banco (`mensagens_nao_lidas`, que respeita saída e silêncio da conversa); o cliente apenas exibe.

## GIF no post, 64 (23/12/2026)
Checklist verificado:
3. Entrada: tipo pela assinatura real; tamanho (3 MB), quadros (120) e pixels totais (60 M) limitados antes de decodificar; sharp com `failOn: error`; nada vindo do cliente é confiado (nome, tipo e dimensões são ignorados; o servidor refaz tudo).
4. Mídia: o GIF original nunca é armazenado; a saída é WebP novo sem metadados; caminho gerado pelo servidor (`<autor>/<post>/<n>.webp`); bucket privado com URL assinada de curta duração; as regras do Storage não mudaram (mime `image/webp`).
5. Abuso: mesma cota de envio e limite de posts já existentes; no máximo 2 tentativas de reencode (~2 s cada) por GIF.
6. Config: nenhum domínio novo na CSP (`img-src` já cobre o Storage e `blob:`); sem serviço externo de GIFs.
8. LGPD: metadados e comentários do GIF descartados no reencode.
Riscos residuais: (baixa) custo de CPU por GIF de 120 quadros (limitado pelo limite de posts por hora); (baixa) WebP animado não respeita "movimento reduzido" do navegador.

## Fotos da Agenda Diária, ticket 65 (28/12/2026)
Escopo: migration `20261228110000_agenda_fotos_diaria.sql` (tabela `private.agenda_foto`, `agenda_importar_fotos`, `agenda_ler_foto`, ajustes aditivos em `agenda_montar`, `agenda_salvar_rascunho`, `agenda_publicar`), rota `/agenda-fotos/[edicao]/[foto]`, leitor de imagens do PDF (`pdf/extrair.ts`, `fotos.ts`, `normalizarFoto.ts`), galeria e editor.
1. Controle de acesso: tabela com RLS ligada, sem política e sem `grant`; funções `security definer`, `search_path=''`, `execute` só a `authenticated`, chamador validado dentro (editor para importar; membro ativo para ler). Rascunho: só o dono importa; só editor lê; membro nunca. Publicada: só a foto incluída e dentro do prazo. Testado em `supabase/tests/agenda_fotos.test.sql` (anônimo, membro, suspenso, editor, outro editor, admin), em transação revertida na produção. Sem IDOR: a rota exige os dois UUIDs e o banco confere que a foto é daquela edição.
2. Sessão: nada novo; a rota usa a sessão do próprio usuário, sem `service_role`.
3. Entrada e saída: as imagens vêm do PDF lido no servidor (já validado: assinatura, 4 MB, 12 páginas, sem conteúdo ativo) e são **reencodadas** com `sharp` (limite de pixels de origem, WebP novo, sem metadados); o editor não envia arquivo de imagem. O banco confere tamanho (até 256 KiB) e o contêiner RIFF/WEBP; legenda até 240 caracteres, sem quebra de linha, texto simples (React escapa; vira `alt`). Resposta com `Content-Type: image/webp`, `nosniff`, `no-store`.
4. Mídia: EXIF e metadados descartados na conversão; sem Storage novo; nomes de arquivo inexistentes (a rota usa UUID).
5. Abuso: importação 20 por minuto, 8 fotos e 256 KiB cada; leitura do PDF continua com 10 por hora; espaço no banco limitado a ~2 MiB por edição e 30 dias de guarda.
6. Config: nenhuma dependência nova (`sharp` já existia, usado também no GIF); CSP inalterada (`img-src 'self'` cobre a rota); sem segredo novo.
7. Dependências: `npm audit` sem achados.
8. LGPD: as fotos podem mostrar colaboradores; ficam só para membros ativos, por até 30 dias, apagadas em cascata com a edição; texto de privacidade atualizado; nenhum reconhecimento de pessoas nem associação de nomes.
9. Auditoria: importação de fotos não tem ação própria (a publicação e a substituição já são auditadas em `agenda_publicada`/`agenda_substituida`).
Riscos residuais: (baixa) um editor que chame a RPC direto pode gravar bytes com cabeçalho RIFF/WEBP que não sejam uma imagem válida; mitigado porque é papel de confiança, a resposta sai como `image/webp` com `nosniff` e o formato é decodificado só pelo navegador do membro; (baixa) `agenda_ler_foto` não tem limite por minuto (é `stable`) e cada resposta tem até ~350 KB em base64, só para membro autenticado; (baixa) crescimento do banco e dos backups por causa das imagens em `bytea` (até ~60 MiB no pior caso); (info) a seleção automática de candidatas é heurística e depende do editor conferir as bordas da imagem.

## Aviso da Agenda retroativo, ticket 66 (28/12/2026)
Escopo: corpo de `private.agenda_aviso` e `private.agenda_criar_aviso` (continuam `security definer`, `search_path=''`, sem execute para anon/authenticated nas duas; a leitura segue só por `feed_posts`/`posts_novos`, que já exigem membro ativo) e um insert de backfill na migration.
1. Acesso: nada novo exposto; teste SQL cobre anônimo, membro, suspenso, admin e editor (não cria aviso quem não publica). 2. Sessão: sem mudança. 3. Entrada: sem entrada nova (texto do post vem de data e título já validados, com `left(..., 280)`). 4. Mídia: n/a. 5. Abuso: continua um aviso por edição (`unique(agenda_id)`), limites de publicação inalterados; o aviso não é editável nem removível pelo autor (gatilho do ticket 52). 6. Config: nada. 7. `npm audit` inalterado (sem código web). 8. LGPD: sem dado novo. 9. Auditoria: publicação e troca continuam auditadas.
Resíduo (baixo): publicar edição velha cria um post com `created_at` de agora, que sobe ao topo do Geral naquele dia; é o comportamento pedido.

## Eventos: busca e calendário, ticket 67 (28/12/2026)
Escopo: web e Android (o cliente filtra dados já autorizados); sem banco, sem endpoint, sem dependência nova. No Android, busca (60 caracteres) e dia ficam só em memória da tela e vão para o estado salvo da própria tela (não para disco), e o lembrete direto da linha usa o mesmo `lembrarEvento` de antes (o banco confere de novo).
1. Acesso: nenhuma tabela/função tocada; a lista continua vindo de `evento_listar` (RLS/funções do ticket 50/55). 2. Sessão: sem mudança. 3. Entrada/saída: busca limitada a 60 caracteres, usada só para comparar texto em memória (sem regex montada da entrada, sem SQL); tudo renderizado pelo React (sem `dangerouslySetInnerHTML`); o filtro não vai para URL nem storage. 4. Mídia: capas continuam por URL assinada curta gerada no servidor. 5. Abuso: sem chamada nova ao banco por tecla digitada. 6. Config: CSP e cabeçalhos inalterados; a rota `/eventos-previa` entra na lista de prévias do proxy, que só vale em dev ou `PREVIEW_UI=1`. 7. `npm audit` sem achados. 8. LGPD: sem dado novo. 9. Auditoria: n/a.
Sem riscos residuais novos.

## Posts com tema, ticket 68 (28/12/2026)
Escopo: migration `20261228150000_post_tema.sql` (não aplicada), web (cartão, compositor, edição), prévia e Android (68d: cartão, compositor, edição).
1. Acesso: `post.tema` só muda por `publicar_post`/`editar_post` (security definer, `search_path=''`, execute só para authenticated); cliente não tem UPDATE na tabela; `post_tema_uso` com RLS, sem política e sem grant (teste: permission denied para membro e anon); outro membro não edita tema alheio (mesmo erro de "não existe"); suspenso recusado; evento/Agenda recusados por check e enquete pela função. 2. Sessão: sem mudança. 3. Entrada/saída: tema só da lista fixa, validado no banco e de novo na ação do servidor; texto de injeção recusado em teste; id desconhecido vindo do banco é ignorado no cliente; a arte vem do catálogo gerado (formas SVG, teste proíbe `<`, script, href, url e http) e o React escapa tudo, sem `dangerouslySetInnerHTML`. 4. Mídia: o tema nunca substitui nem recorta a foto do usuário. 5. Abuso: teto de 3 aplicações por pessoa em 24 h no banco, sob advisory lock, sem devolver a cota ao apagar o post; registros com mais de 2 dias descartados na própria função. 6. Configuração: CSP já permite `style-src-attr` (atraso da animação); nenhum segredo, nenhuma dependência nova (`npm audit`: 0). 7. Dependências: nenhuma. 8. LGPD: o registro de uso guarda só perfil, post, tema e hora, e é descartado em 2 dias. 9. Auditoria: não é ação administrativa.
Resíduo (baixo): antes de aplicar a migration, o cliente novo que publicar com tema recebe erro genérico (a função antiga não conhece `p_tema`); por isso a migration vai antes do deploy do web e antes de distribuir o APK. Android: `tema` é validado contra o catálogo antes de ir à rede (`require`), códigos `tema_invalido`/`tema_indisponivel`/`limite_temas` entram na lista de erros conhecidos (mensagem própria, sem detalhe interno); o id vindo do banco só vira arte se existir no catálogo; a arte é desenhada em Canvas (sem WebView, sem HTML).


## Aniversários, ticket 69 (28/12/2026)
Escopo: migrations `20261228160000_aniversarios_enum.sql` e `20261228160100_aniversarios.sql` (aplicadas na produção em 28/12/2026), web (69b) e Android (69c).
1. Acesso: 6 tabelas em `private` com RLS ligada, sem política e sem grant (teste: permission denied para membro e anônimo); funções `security definer`, `search_path=''`, `execute` revogado de `public`/`anon`, liberado só a `authenticated`; as rotinas de cron e `aniversario_criar_cartao` sem execute para ninguém. Data só visível à própria pessoa e a mútuos (testado: não mútuo não vê perfil, menu, feed, detalhe, leitura direta em `public.post`, curtir, comentar, reações, comentários). Achado e corrigido no desenho: `post_select` deixava qualquer membro ler o cartão pela tabela; agora exige `aniversario_cartao_ok`. A autora do cartão não edita nem remove (gatilho). Suspenso recusado em todas as funções.
2. Sessão: nada novo.
3. Entrada/saída: mês/dia validados no banco (datas impossíveis recusadas); texto do cartão é fixo e gerado pelo banco; o cliente renderiza pelo React/Compose, sem HTML.
4. Mídia: o cartão usa o avatar já existente (URL assinada curta), arte própria em SVG/Canvas.
5. Abuso: 3 alterações em 30 dias sob advisory lock; um cartão por pessoa por ano; menu limitado a 200 linhas; limpeza diária.
6. Config: sem segredo, sem dependência nova.
7. Dependências: `npm audit` (ver commit do 69b).
8. LGPD: dado mínimo (dia e mês, opcional, sem ano), visível só a mútuos, apagado ao anonimizar e ao apagar; visto/ocultar apagados em cascata; notificação sem push.
9. Auditoria: nada administrativo (o admin não preenche por ninguém).
Riscos residuais: (baixa) cartão agrupado depende do primeiro autor estar ativo; (info) migration do enum precisa ser aplicada e commitada antes da principal; (info) quem ganha o cartão e depois muda a data revela, a mútuos, apenas o que já viam.

## Próximos eventos no topo do feed, ticket 70a (30/12/2026)
Escopo: web (faixa no `/feed`, prévia e ajustes em `LembrarMe`); sem banco, sem endpoint, sem dependência nova.
1. Acesso: a lista vem de `evento_listar`, que exige membro ativo; `/feed` continua com `exigirMembro` (sem sessão, redireciona para `/entrar`, conferido). 2. Sessão: sem mudança. 3. Entrada/saída: nenhuma entrada nova; texto renderizado pelo React; o link usa só o id já validado como UUID. O cenário da prévia é comparado com uma lista fixa. 4. Mídia: a faixa não usa capa. 5. Abuso: uma consulta por abertura do feed (até 100 linhas), sem consulta periódica; o lembrete usa a mesma ação e o mesmo limite de antes. 6. Config: prévia só com `next dev` ou `PREVIEW_UI=1`; falha da consulta não mostra detalhe. 7. Dependências: nenhuma nova; `npm audit` aponta 1 moderada já existente (`minimatch` 11, DoS por padrão glob, só ferramenta de desenvolvimento; `npm audit --omit=dev` limpo), a corrigir com `npm audit fix` em ticket próprio. 8. LGPD: ao navegador vão só os campos do cartão (sem descrição, capa nem criador; coberto por teste); nada em URL de busca, storage ou feed offline. 9. Auditoria: n/a.
Sem riscos residuais novos. Limite funcional (100 linhas da função) registrado no ticket.

## Próximos eventos no topo do feed, ticket 70b (30/12/2026)
Escopo: Android (regras, tela e carga no `FeedViewModel`); sem banco, sem endpoint, sem dependência nova.
1. Acesso: mesma `evento_listar` (exige membro ativo); abrir o evento passa por `evento_obter`, que confere de novo. 2. Sessão: o estado é do ViewModel de cada conta (chave pelo id), então a faixa não passa de uma conta para outra. 3. Entrada/saída: id e datas validados na leitura; data ilegível fica de fora; só texto simples. 4. Mídia: não usa capa. 5. Abuso: uma consulta por carga do feed; o relógio de um minuto só refaz a conta na memória, sem rede. 6. Config: falha não mostra detalhe. 7. Dependências: nenhuma nova. 8. LGPD: descrição e capa descartadas antes de guardar no estado; nada em disco. 9. Auditoria: n/a.
Sem riscos residuais novos.

## Widget do feed no Android, ticket 71a (30/12/2026)
Escopo: Android (dados, atualização e limpeza do widget); sem banco, sem endpoint, duas bibliotecas novas do Google (Glance e WorkManager).
1. Acesso: mesmas `feed_posts` e `enquetes_dos_posts` com a sessão da pessoa (RLS); o perfil é conferido antes, porque a pessoa suspensa recebe feed vazio e não erro; admin só com aal2; nada da Administração é consultado. Cartão de aniversário é descartado antes de gravar. 2. Sessão: a renovação passa pela trava única da `SupabaseApi`; sessão expirada ou recusada apaga também a cópia offline; a saída esconde o conteúdo antes de esperar a rede; troca de conta durante a consulta descarta a resposta (testado). 3. Entrada/saída: resposta validada pelos mesmos modelos do feed; texto simples, cortado em 140 caracteres. 4. Mídia: nenhuma imagem é baixada. 5. Abuso: 1 consulta por hora, 1 pedido manual por minuto, cada aba no máximo uma vez, nada sem widget na tela. 6. Config: sem segredo; a agenda do WorkManager guarda só o sinal "pedido manual". As bibliotecas acrescentam ao app as permissões WAKE_LOCK, RECEIVE_BOOT_COMPLETED e FOREGROUND_SERVICE (nenhuma pede autorização à pessoa). 7. Dependências: versões fixas e hashes no `verification-metadata.xml` (só acréscimos). 8. LGPD: guarda o mínimo, cifrado (AES-GCM, chave no Keystore, com conta, aba e hora no AAD), por 24 h. 9. Auditoria: nada administrativo.
Riscos residuais: (baixa) post apagado, sessão expirada ou suspensão só somem na atualização seguinte: cerca de 1 h, ou até 24 h sem internet (aceito pelo dono); (baixa) se o Android encerrar o processo no meio de uma renovação de token, a pessoa pode ter de entrar de novo: o risco já existia com o app aberto e passa a existir também em segundo plano.

## Widget do feed no Android, ticket 71b (30/12/2026)
Escopo: Android (desenho, configuração, toques e Preferências); sem banco, sem endpoint, sem dependência além das da 71a.
1. Acesso: o widget só lê; abrir um post passa por `feed_posts` (RLS), que confere de novo. 2. Sessão: sem conta validada não há conteúdo nem configuração; a escolha é presa à conta. 3. Entrada: o destino do toque é conferido na chegada (UUID, aba conhecida ou "publicar"), porque a `MainActivity` é exportada; o "+" só abre a tela, não publica. A tela de configuração é exportada (quem a abre é a tela inicial): só aceita id de widget deste app e só grava com o toque da pessoa; outro app consegue no máximo abri-la. O receptor não é exportado. O aviso de "widget adicionado" usa um PendingIntent mutável (o Android preenche o id), com Intent explícito para essa mesma tela. 4. Mídia: nenhuma. 5. Abuso: "Atualizar" limitado a um pedido por minuto. 6. Config: prévia só com dados fictícios; recusa da tela de bloqueio em `xml-v36`. 7. Dependências: sem mudança. 8. LGPD: o aplicativo da tela inicial recebe o texto exibido (até 140 caracteres por post); a pessoa é avisada na configuração e pode ocultar. 9. Auditoria: nada administrativo.
Riscos residuais: (baixa, aceito pelo dono) não há como impedir captura de tela do widget; (baixa) fabricantes com tela de bloqueio própria podem ignorar `not_keyguard`: conferir em aparelho.

## Enquete com tema, ticket 68e (30/12/2026)
Escopo: migration `20261230100000_enquete_com_tema.sql` (aplicada na produção em 30/12/2026), web e Android.
1. Acesso: `publicar_post_com_enquete` recriada com `security definer`, `search_path = ''`, `execute` revogado de `public`/`anon`; a assinatura antiga é derrubada (sem versão ambígua); `editar_post` só perde a recusa da enquete (dono, janela de 30 min e recusa em Evento/Agenda iguais). 3. Entrada: tema da lista fixa, validado na ação do servidor, no app e no banco; opções da prévia renderizadas pelo React. 5. Abuso: o teto de 3 em 24 h vale também para enquete (passa por `publicar_post`); recusa desfaz post e enquete juntos. 2, 4, 6, 7, 8 e 9: sem mudança (nenhuma tabela, segredo, dependência ou dado pessoal novo).
Dependências (`npm audit` em 30/12/2026): 1 aviso moderado novo, anterior a este ticket: `minimatch` 11.0.0 a 11.0.24 (GHSA-p9q2-3w37-w9wr, consumo de CPU ao compilar padrões). Falta: `npm audit fix` num commit próprio.

## Migrations do 2FA recuperadas da produção (30/12/2026)
`20261229113230_pedido_novo_2fa.sql`, `20261229113433_pedido_novo_2fa_ajuste.sql` e `20261229113554_pedido_novo_2fa_limite.sql` estavam só na produção; copiadas do histórico do Supabase com md5 conferido (já aplicadas: não aplicar de novo). Corpos das funções ativas iguais aos do repositório.
Pendências:
- (média, disponibilidade) O boletim `2026.12.29.1` anunciou "Perdi meu autenticador" e códigos de recuperação do admin, mas nenhum código web ou Android no repositório chama essas funções. Falta localizar o código (provável outra máquina) ou refazer a tela.
- (média, processo) `public.mfa_pedido`, `private.mfa_codigo_recuperacao` e `private.mfa_recuperacao_estado` têm RLS ligada, sem política e sem grant, mas não há teste de RLS nem das funções no repositório. Falta `supabase/tests/` para elas.
