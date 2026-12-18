# 48 — Mensagens diretas (desenho aprovado em 18/12/2026)

Só desenho e especificação. **Nada implementado nem aplicado na produção.** A implementação segue os tickets 48a a 48f, cada um só quando o dono pedir. Base de ideias: modelo de mensageria do dono (grupos, operadores, mensagens, situações), adaptado; não se copia `integracao_*`, `syslog_*`, `departamentos`, `tmp_*`, `xxx_*` nem `senha`.

## Decisões do dono (rodadas Q1 a Q21)
- **Escopo**: conversa 1:1 só com texto. O modelo aceita `tipo = 'grupo'`, sem tela de grupo.
- **Quem inicia**: só seguidores mútuos. Se o seguimento mútuo acaba, o histórico continua visível e ninguém envia mensagem nova até voltarem a ser mútuos.
- **Bloqueio** (obrigatório, junto): vale nos dois sentidos, sem avisar a pessoa; rompe o seguimento mútuo, impede seguir e marcar de novo, esconde os Instants entre os dois. Posts continuam visíveis.
- **Mensagem**: responder a uma mensagem sim; encaminhar não; editar por 30 min com marca "editada"; "apagar para todos" deixa "mensagem apagada"; "apagar conversa só para mim" (`oculta_ate`). Confirmação de leitura ("visto") com opção em Preferências para desligar nos dois lados. Silenciar conversa.
- **Retenção**: sem prazo, até a pessoa apagar.
- **Privacidade**: o admin não lê conversas. Denúncia anexa o recorte das últimas 20 mensagens, guardado por 30 dias, lido só pelo admin com 2FA e registrado em `log_auditoria`; depois da denúncia o app oferece bloquear. Sem criptografia ponta a ponta: termos e privacidade dizem que o texto fica legível no banco.
- **Contas**: suspensa ou desativada aparece como "conta indisponível", sem envio, e volta se reativada; anonimizada ou excluída fica com autor "conta removida".
- **Entrega**: consulta adaptativa (3 a 5 s com conversa aberta e aba visível; 30 a 60 s na lista), pedindo só o que veio depois do último id. Sem Realtime (sessão da web é cookie HttpOnly). Sem internet o envio fica desligado e o texto fica no campo. Id da mensagem gerado na tela: envio repetido não duplica. Manutenção ligada: mensagens indisponíveis com o resto.
- **Aviso**: item "Mensagens" na navegação com contador próprio de não lidas (fora do sino). Push (web e Android) só diz "X enviou uma mensagem", sem conteúdo, com chave própria em preferências; no Android o toque abre a conversa (deep link só para mensagens).
- **Limites no banco**: 30 mensagens/min por pessoa, 20 conversas novas/dia, 200 conversas por pessoa, 1.000 caracteres por mensagem.

## Modelo (todas fechadas: RLS ligada, sem política e sem grants; acesso só por funções `security definer` com `search_path = ''`)
- `conversa(id, tipo, par_menor, par_maior, ultima_mensagem_em, criada_em)`; par único para `tipo = 'direta'`.
- `conversa_participante(conversa_id, perfil_id, lido_ate, nao_lidas, silenciada, oculta_ate, saiu_em, pode_enviar, administrador)`; `nao_lidas` mantido pelo banco.
- `mensagem(id bigint, id_cliente uuid único por autor, conversa_id, autor_id, texto, resposta_a, criada_em, editada_em, removida_em)`; índice `(conversa_id, id)`.
- `bloqueio(quem_bloqueia, bloqueado, criado_em)`.
- Funções: `iniciar_conversa`, `enviar_mensagem`, `listar_conversas`, `listar_mensagens`, `marcar_lida`, `editar_mensagem`, `apagar_mensagem`, `ocultar_conversa`, `silenciar_conversa`, `bloquear`, `desbloquear`, `denunciar_mensagem`, preferência de "visto". `iniciar_conversa` devolve a mesma resposta para quem não pode ser contactado (sem enumeração).
- Notificações: tipo `mensagem` no enum e em `push_preparar` (sem conteúdo no push); preferência própria em `push_preferencia`.
- Denúncia: novo alvo `mensagem`; recorte guardado por 30 dias; limpeza pela função de limpeza existente.

## Tickets
- 48 (este): desenho, especificação, termos e privacidade (texto a revisar pelo dono).
- 48a: banco, bloqueio, limites e testes de RLS (anônimo, membro, bloqueado, suspenso, admin; IDOR; contadores) em transação revertida na produção.
- 48b: web (caixa de entrada, conversa, bloquear, denunciar).
- 48c: Android.
- 48d: push, contador e preferência (web e Android; deep link da conversa).
- 48e: fila de denúncias de mensagem para o admin (web e app), antes de convidar mais gente.
Ordem fixada pelo dono; migration, função e deploy só mediante ordem expressa.

## Riscos para `seguranca.md` (quando implementar)
Assédio e spam (bloqueio, limites, mútuos); conteúdo ilegal em conversa privada (só pela denúncia com recorte); enumeração (`iniciar_conversa` uniforme); custo da consulta periódica (índice, "só o novo", pausa com aba oculta); texto legível no banco (transparência nos termos); cascata na exclusão de conta e no bloqueio.
