# 70. Próximos eventos no topo do feed (30/12/2026)

Pedido do dono: eventos em destaque no topo da tela inicial, para ninguém esquecer e para o acesso ser fácil. Aprovado em grill (Q1 a Q19) e detalhado na proposta visual `e-Stagram_Feed_70a_UI-UX.md` e no protótipo `e-Stagram_Feed_70a.html`. Reabre a decisão do ticket 50 que trocou o cartão "Próximo evento" pelo post.

## Decisões
- **Onde**: abaixo da saudação festiva e acima da Agenda, igual em Geral e Seguindo. Rola com a página.
- **Quais**: ativos e não terminados que já começaram ou começam até o dia D+14 (calendário de Brasília, dia inteiro incluído), de qualquer membro.
- **Ordem e corte**: primeiro quem começa de hoje em diante, por início; depois quem começou antes de hoje. Empate por id. No máximo 5, com o corte no fim.
- **Cartão**: data, selo ("Acontecendo agora", "Hoje", "Amanhã", "Em N dias"), título em até 2 linhas, horário, local e "Lembrar-me". O cartão inteiro abre o evento. Sem capa, descrição nem total de lembretes.
- **Lembrar-me**: some só com os dois horários vencidos e sem lembrete salvo. Faixa e post do mesmo evento mostram sempre o mesmo estado.
- **Some por completo**: sem eventos, com falha na consulta ou sem conexão. Não entra no feed salvo no aparelho.
- **Movimento**: nenhuma animação nem avanço automático. Setas a partir de 768 px (só quando há o que rolar); ←, →, Home e End com o foco na faixa; dedo no celular. Um evento só ocupa a largura toda.
- **Não muda**: post do evento no Geral, navegação do celular, página Eventos. Não dá para dispensar a faixa.
- **Atualização**: ao abrir ou recarregar o feed, e ao salvar um lembrete. Sem consulta periódica.

## 70a, web (implementado em 30/12/2026, local)
- `features/eventos/faixa.ts` (regras puras) e `faixa.test.ts`; `FaixaEventos.tsx` (servidor), `TrilhoEventos.tsx` (rolagem, setas, teclado, conexão), `faixa.module.css`.
- `LembrarMe.tsx`: opções `discreto`, `ocultarSemOpcao` e `referencia`; acompanha o lembrete que o servidor devolve.
- Prévia com dados fictícios: `/eventos-topo-previa` (só `next dev` ou `PREVIEW_UI=1`).
- Sem migration: usa `evento_listar('proximos')`.
- Conferido em navegador (375, 1000 e 1280 px, claro e escuro) e no `/feed` com um Supabase falso local: posição, duas abas, falha da consulta, offline e lembrete sincronizado entre faixa e post. Pendente: leitor de tela, zoom de 200% e celular de verdade.

## Limite conhecido
`evento_listar` devolve no máximo 100 eventos, por início. Com 100 ou mais eventos em andamento iniciados antes de hoje, os próximos não chegariam à faixa. Improvável com os tetos atuais (membro comum: 2 ativos; duração máxima de 30 dias). Se um dia ocorrer, a correção é no banco.

## 70b, Android (implementado em 30/12/2026, sem APK)
Web aprovada pelo dono em 30/12/2026. Mesmas regras; sem migration nem função nova.
- `eventos/FaixaEventos.kt` (regras puras, espelha `faixa.ts`) e `FaixaEventosTest.kt`; `ui/FaixaEventos.kt` (tela).
- `FeedViewModel` carrega `evento_listar('proximos')` junto com a primeira página, ao atualizar e quando a internet volta. Falha em silêncio, só em memória (sem descrição nem capa) e fora da cópia local. O lembrete salvo muda na faixa e no post.
- Diferenças da web: o app não tem cartão da Agenda, então a faixa fica entre a saudação e a caixa de publicar; "Início" e as abas continuam fixas acima dela; os cartões deslizam livres, sem setas e sem encaixe; a seleção e os selos são refeitos a cada minuto com a tela visível.
- Quem não segue ninguém também vê a faixa na aba Seguindo vazia.
- Pendente: aparelho de verdade (`docs/ANDROID-TESTES-PENDENTES.md`).
