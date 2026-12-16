# 07 — Instants (visualização única)
Depende de: 02, 03, 04 (seguir mútuo, notificações), 05 (denúncias e auditoria).
Status: **implementado em 16/12/2026 (dev), aguardando o dono.** Aprovado pelo dono em 15/12/2026. Decisões do dono: igual ao Instagram; destinatários = seguidores mútuos; resposta só com reação de emoji; entra como fatia 7.

Referência: o recurso "Instants" lançado pelo Instagram em maio de 2026 (foto feita na hora, enviada a um grupo pequeno, some depois de vista, expira em 24 h, sem edição, legenda opcional, desfazer logo após enviar).

## O que é, no e-Stagram
- Foto tirada na hora pela câmera (sem enviar da galeria), com legenda opcional (até 100 caracteres), sem filtros nem edição.
- Enviada aos **seguidores mútuos** no momento do envio (a lista é congelada em `instant_destinatario`).
- Cada destinatário vê **uma vez**; depois some só para ele. Quem não abrir em 24 h perde. Quem enviou vê quem abriu e as reações.
- Destinatário reage com **um emoji** de uma lista fixa (sem texto livre; DM continua fora da v1).
- Aparece como uma pilha de fotos num cartão no topo do feed e em notificações (sem push na v1). Nunca entra no feed, no perfil nem em busca.
- Desfazer: até 10 s após enviar, se ninguém abriu.
- Sem arquivo/salvamento do autor na v1 (decisão a revisar depois; menos dado guardado, menos LGPD).

## Desenho técnico
- Tabelas (com RLS e testes no mesmo ticket): `instant` (autor, legenda, `arquivo_path`, `criado_em`, `expira_em = criado_em + 24 h`, `desfeito_em`, `retido_ate`), `instant_destinatario` (instant, destinatário, `visto_em`, `reacao`), sem acesso direto das tabelas ao cliente.
- Storage: bucket **privado** `instants`; caminho gerado pelo servidor (`<autor>/<uuid>.jpg`); autor só escreve na própria pasta; destinatário nunca lê direto.
- Envio: foto capturada com `getUserMedia`, redesenhada em canvas (remove EXIF), JPEG ≤ 1280 px e ≤ 1 MB; função `enviar_instant` (security definer) calcula os mútuos, limita a 20 por dia por autor e até 200 destinatários.
- Visualização única, imposta no banco: `abrir_instant(id)` faz `update ... set visto_em = now() where visto_em is null returning` (atômico, vence corrida de duas abas). Só quem abriu com sucesso recebe URL assinada de 30 s; a política do Storage só permite ler o objeto a quem está em `instant_destinatario` com `visto_em` nos últimos 60 s. Resposta com `Cache-Control: no-store`; o service worker nunca guarda Instants.
- Limpeza: job (pg_cron + Edge Function) apaga o arquivo no Storage e os dados quando todos viram ou passa de 24 h; exceção abaixo.
- Moderação: destinatário pode denunciar enquanto vê. A denúncia **retém** a foto por até 30 dias só para o admin analisar (acesso do admin só a Instants denunciados, registrado em `log_auditoria`). O termo de uso precisa dizer isso.
- Notificação: tipo `instant` (e `reacao_instant`) na tabela da fatia 4.
- Permissões do navegador: `Permissions-Policy: camera=(self)` só na rota `/instants/novo` (hoje é `camera=()` em tudo); CSP não muda (MediaStream não passa por `media-src`).

## Limites que o dono precisa saber (não dá para esconder)
- **Captura de tela não é bloqueável na web.** O Instagram bloqueia no app nativo. Na PWA só dá para avisar. Na fase 2 (Android) usar `FLAG_SECURE`. "Some depois de visto" vale para o app, não é garantia contra quem fotografa a tela.
- "Só pela câmera" é uma regra de interface; o servidor não consegue provar a origem da foto.
- Os 60 s de tolerância na leitura existem para a imagem carregar; nesse intervalo quem tem o link assinado pode baixar. O link dura 30 s e só vale para o destinatário.

## Checklist de segurança específico
1. IDOR: abrir ou reagir a Instant de terceiro (testar anônimo, membro não destinatário, suspenso, já visto, expirado, desfeito).
2. Corrida: duas abas abrindo ao mesmo tempo; só uma recebe o arquivo.
3. Escalada: admin só lê Instant denunciado e retido; leitura auditada.
4. Abuso: limite diário, teto de destinatários, silenciar remetente (propor) e denúncia; sem envio em massa.
5. Mídia: validar assinatura do arquivo e tamanho no servidor, EXIF removido, nome gerado pelo servidor.
6. Privacidade: nada em log; exclusão da conta apaga Instants (arquivo e linhas); texto no termo e no aviso.
7. Cache: nenhum Instant em cache do navegador, do service worker nem da CDN.

## Pronto quando
- Testes SQL de RLS, de visualização única (corrida), expiração, desfazer, limite e retenção por denúncia; teste da política do Storage.
- E2E: enviar, abrir uma vez, tentar abrir de novo (negado), expirar.
- Acessibilidade: câmera com alternativa de teclado e leitor de tela, texto alternativo da legenda, reação por botões rotulados.

## Adendo (16/12/2026): silenciar remetente
Aprovado e implementado (migration `instants_silenciar`): quem silencia deixa de ver e de ser notificado dos Instants daquela pessoa; o remetente continua vendo a pessoa como "ainda não viu". Desfazer em `/instants` ("Silenciados").
