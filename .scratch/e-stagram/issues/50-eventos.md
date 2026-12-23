# 50 — Eventos da empresa (desenho aprovado em 22/12/2026)

**Status (22/12/2026): 50a (banco), 50b (disparo) e 50c (web) implementados** a pedido do dono, com visual da especificação UI/UX Eventos v1.0. O **50d (Android, 0.6.0 código 17)** foi implementado a pedido do dono em 22/12/2026, sem migration nova (usa as funções `evento_*` já em produção). Cada deploy liga a manutenção antes e a desliga depois.

## O que é
Um lugar único para os eventos da empresa. Quem tem a permissão de organizador cadastra o evento; o evento vira um post no feed Geral; qualquer membro pode pedir um **lembrete** e é avisado na véspera e/ou no dia. Não há confirmação de presença.

## Decisões do dono (rodadas Q1 a Q26)
- **Quem cria**: permissão avulsa **"organizador de eventos"**, concedida e revogada pelo admin (auditada), no molde do "editor da Agenda". Não é papel de moderador.
- **Campos**: título, descrição, início, fim opcional, dia inteiro (sim/não), local em texto, endereço opcional com botão "Abrir no mapa" (ticket 54), link opcional, capa opcional. **Sem** categoria, vagas nem recorrência (cada ocorrência é um evento novo).
- **Público**: todos os membros ativos, em todos os eventos. **Fica fora da v1**: grupos, "por setor" e pessoas selecionadas (o dono pediu para deixar sem definição por enquanto). Observação de segurança para o dia em que voltar: o `setor` do perfil é texto livre editável pelo próprio membro, então **não pode** servir de regra de acesso.
- **Sem RSVP**: não existe "Vou / Talvez / Não vou" nem lista de confirmados. Só **"Lembrar-me"**.
- **Lembrar-me**: o toque abre uma folha com "Na véspera (17h)" e "No dia (1 hora antes)"; evento de dia inteiro usa 8h do dia. Vêm marcadas as opções ainda disponíveis; opção cujo horário já passou fica desabilitada. A pessoa pode mudar ou desligar. Fuso `America/Sao_Paulo`.
- **Privacidade do lembrete**: ninguém vê quem pediu (nem o organizador). O **total** ("N pessoas com lembrete") aparece para todos, só no detalhe do evento, nunca no cartão do feed; contador mantido por gatilho no banco.
- **Avisos** (sino e push, só para quem tem lembrete ativo): lembrete, mudança de data, hora, local ou link, e cancelamento. Mudança só de descrição não avisa. No máximo 1 aviso de alteração por evento a cada 30 minutos. Mudança de data/hora recalcula os lembretes pendentes. **Não há aviso de evento novo** (o post no Geral cumpre esse papel). Preferência de push única: "Lembretes de eventos", padrão ligada. Push sem conteúdo sensível (só título e horário).
- **Post no feed Geral**: cada evento novo gera um post do tipo "evento", com o **organizador como autor** e cartão próprio (capa, título, data e hora, local, botão "Lembrar-me", "Ver detalhes"). Aparece **só no Geral** (nem no perfil, nem no Seguindo). Curtir e comentar liberados; o post pode ser denunciado como qualquer post. O autor não edita o post por fora: só o evento o altera. O cartão acompanha o evento (edição atualiza; cancelamento mostra "Cancelado" com o botão desabilitado) e **sai do Geral quando o evento termina** (ou 7 dias após o cancelamento, o que vier antes). O banco cria o post na mesma transação do evento; o cliente nunca decide isso.
- **Compatibilidade**: o post do evento leva um texto de reserva legível, para versões antigas do Android mostrarem um post comum e não um cartão em branco.
- **Edição e remoção**: edita e cancela o criador e o admin; só o admin remove de vez. Cancelado fica visível por 7 dias. Sem denúncia de evento próprio (o admin remove); o post continua denunciável.
- **Interface**: item **Eventos** na navegação (abas Próximos e Passados), página de detalhe e botão "Adicionar ao calendário" (`.ics` gerado no servidor). O cartão "Próximo evento" no feed da proposta original foi substituído pelo próprio post.
- **Guarda**: **30 dias depois do fim** de cada evento. Depois, apagar de verdade: evento, capa no Storage, post com curtidas e comentários, lembretes e avisos. Job diário do `pg_cron` (mesmo padrão da Agenda). Excluir a conta apaga os lembretes da pessoa. Termo de privacidade com texto genérico (lembrete guardado até 30 dias após o evento; só o total é público).
- **Ordem**: primeiro a web (50a a 50c), validada pelo dono; só depois o Android (50d).

## Modelo (tabelas fechadas: RLS ligada; acesso por funções `security definer` com `set search_path = ''`, `execute` revogado de `public`/`anon`)
- `evento_organizador(perfil_id, concedido_por, concedido_em)`.
- `evento(id, titulo, descricao, inicio, fim, dia_inteiro, local, link, capa_path, estado 'ativo'|'cancelado', criado_por, post_id, total_lembretes, cancelado_em, expira_em)`. Tetos de tamanho no banco; `link` só `https`.
- `evento_lembrete(evento_id, perfil_id, na_vespera, no_dia, criado_em)` com chave primária `(evento_id, perfil_id)`.
- `evento_aviso(evento_id, perfil_id, tipo, instante)` com chave única, para o disparo ser **idempotente** (nenhum aviso em duplicidade se o job rodar duas vezes).
- Post: coluna de tipo e referência ao evento na tabela de posts existente (a definir no 50a depois de ler o modelo atual do feed); texto de reserva preenchido pelo banco.
- Notificação: novo valor `evento` em `tipo_notificacao` (migration de enum separada, como nos demais tickets).
- Storage: balde privado para capas, nomes gerados pelo servidor, URLs assinadas curtas.
- Funções: `evento_criar`, `evento_editar`, `evento_cancelar`, `evento_remover` (admin), `evento_listar`, `evento_obter`, `evento_lembrar(evento, na_vespera, no_dia)`, `evento_desligar_lembrete`, `evento_conceder_organizador`, `evento_revogar_organizador`, `evento_disparar_avisos()` (pg_cron a cada 5 minutos) e `evento_limpar()` (pg_cron diário).
- Limites no banco (padrões, ajustáveis): 10 eventos por dia por organizador, descrição até 2.000 caracteres, 200 lembretes ativos por pessoa, 60 mudanças de lembrete por hora por pessoa.

## Tickets
- **50a, banco**: enum, tabelas, RLS, funções, post do evento, permissão de organizador, limites, testes SQL (anônimo, membro, suspenso, organizador, admin; IDOR por id de evento e de lembrete).
- **50b, disparo**: job de lembretes (véspera e dia), avisos de mudança e cancelamento, push (preferência "Lembretes de eventos"), limpeza diária, testes de idempotência e de fuso.
- **50c, web**: página Eventos, detalhe, cartão no feed, folha "Lembrar-me", `.ics`, editor do organizador, permissão no painel do admin, preferência de push, termo de privacidade.
- **50d, Android**: implementado (22/12/2026). Menu da conta > Eventos (lista Próximos/Passados, detalhe, formulário do organizador com capa, "Lembrar-me", calendário do aparelho via intent, cancelar, remover pelo admin), cartão do evento no feed sem autor e com reações/comentários, aviso e push `/eventos/<id>` abrindo o detalhe, e aba Administração > Organizadores. Não existe Agenda no Android (ela é só web). Pendente: teste em aparelho real (`docs/ANDROID-TESTES-PENDENTES.md`).

## Checklist de segurança que já entra no desenho
1. **Acesso**: escrita só de organizador e admin; contador e post decididos pelo banco; testes de RLS por papel; sem IDOR em lembrete (cada pessoa só mexe no próprio).
2. **Entrada e saída**: validar no servidor (tamanho, formato); `link` só `https`; texto escapado (sem `dangerouslySetInnerHTML`); no `.ics`, escapar vírgula, ponto e vírgula, barra invertida e remover CR/LF para impedir injeção de campos.
3. **Mídia**: capa com tipo real verificado, EXIF removido, bucket privado; apagamento remove o arquivo.
4. **Abuso**: limites acima; job com consulta limitada por janela de tempo e com índice; um aviso por (evento, pessoa, tipo, instante).
5. **Privacidade (LGPD)**: nada de lista de pessoas; só total; log sem dado pessoal; exclusão e anonimização apagam lembretes.
6. **Auditoria**: criar, editar, cancelar, remover evento e conceder ou revogar a permissão vão para `log_auditoria`.
7. **Depois de cada migration**: advisors de segurança e de performance.


## Ajustes da implementação (50a a 50c) em relação ao desenho acima
- **Capa**: reaproveita o fluxo de imagem dos posts (balde `posts`, caminho `<uid>/<post>/<k>.webp`, reencode no servidor, sem EXIF). Não existe `evento.capa_path`: a capa é a `post_imagem` posição 0 do post do evento; `evento_criar`/`evento_editar` recebem `p_capa` e conferem caminho, tamanho no Storage e dimensões.
- **Post do evento**: `post.evento_id` (único, `on delete cascade`). O autor não edita nem remove o post por fora (gatilho `post_evento_protegido`, erro `post_de_evento`). Moderação de denúncia do post remove o evento inteiro.
- **Leitura**: membros leem `evento` por RLS + `grant` de colunas (sem `criado_por`, `total_lembretes`, `mudanca_em`); o total e o criador vêm de `evento_obter`. O banco devolve os horários dos lembretes (`instante_vespera`, `instante_no_dia`), então a web não faz conta de fuso para lembretes.
- **Notificação**: `notificacao.evento_id`; push `/eventos/<id>`, tag `evento:<id>`; preferência `push_preferencia.evento` (padrão ligada) e `push_definir_preferencias` de 7 parâmetros.
- **Jobs**: `eventos-avisos` a cada 5 min (janela de 2 h, idempotente por `evento_aviso`) e `eventos-limpar` diário.
- **Decisões a confirmar com o dono**: evento "sem fim" termina quando começa (dia inteiro: à meia-noite após o último dia); push de eventos padrão **ligada** (o protótipo mostrava desligada); administrador sem a permissão de organizador não cria evento; cancelados aparecem em "Passados"; "Eventos" entra na barra lateral (desktop) e no menu "Mais" (celular), sem alterar a barra inferior do celular.
- **Fora**: listagem de eventos no painel admin (admin gerencia pelo detalhe do evento).

## Destaque animado no feed (23/12/2026)
Post de evento **ativo** no feed Geral ganha moldura em degradê girando (7 s) e brilho pulsando (3,6 s), só com tokens (`--accent-info`, `--action-primary`, `--action-link`). Não anima no detalhe, nem em evento cancelado. Web: `div.postEvento` em `social.module.css` (parado com `prefers-reduced-motion`). Android: `Modifier.destaqueEvento` em `TelaEventos.kt` (parado com as animações do sistema desligadas). Só visual: sem banco, sem migration, sem dado novo. Pendente: ver em tela real (web e aparelho) e, na web, publicar com deploy quando o dono pedir.
