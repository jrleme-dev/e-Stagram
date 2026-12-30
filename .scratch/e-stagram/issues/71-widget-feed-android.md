# 71: Widget do feed na tela inicial (Android)

Aprovado pelo dono em 30/12/2026 (grill Q1–Q24, resumo confirmado). Só Android; sem migration, sem mudança na web e sem escrita na produção.

## Decisões
- **Q1 aba**: Geral (padrão) ou Seguindo, escolhida em cada widget. **Q2 conteúdo**: autor e começo do texto; "Ocultar conteúdo" deixa só "Fulano publicou, há 5 min".
- **Q3 tela de bloqueio**: não (`not_keyguard`). **Q4 formato**: lista rolável e redimensionável; pequeno mostra só o mais recente.
- **Q5** faixa de próximos eventos fica de fora. **Q6** evento, Agenda e enquete em uma linha simples; **aniversário nunca** (data só para mútuos).
- **Q7/Q11 atualização**: de hora em hora, com internet e sem bateria fraca, e quando o app carrega o feed; sem widget na tela nada roda; não marca presença.
- **Q8 bloqueio entre pessoas**: segue o feed, que hoje não esconde posts.
- **Q9/Q10 imagens**: nenhuma; "2 fotos" em texto e iniciais no lugar da foto de perfil.
- **Q12 prazo**: 24 h sem atualizar e o texto some ("Abra o e-Stagram para atualizar"). Na manutenção não consulta o feed e o prazo segue.
- **Q13 saída, sessão expirada, suspensão**: "Entre no e-Stagram para ver os posts" nos três casos. Saída: na hora; os outros: na atualização seguinte com internet.
- **Q14 outra conta**: "Toque para configurar". **Q15 admin**: mesmo feed, só com sessão 2FA.
- **Q16 toques**: post, título (abre o feed), "Atualizar" (1 por minuto) e "+" (Publicar). Nada de curtir ou comentar.
- **Q17 aparência**: 4×2, até 10 posts, 2 linhas de texto, tokens e tema claro/escuro/sistema do app, sem animação nem tema festivo.
- **Q18 bibliotecas**: Glance 1.2.0 e WorkManager 2.12.0.
- **Q19 descoberta**: lista de widgets do aparelho (prévia com posts fictícios) e seção em Preferências; sem popup. **Q20** tela de configuração antes de criar. **Q21** vários widgets, cada um com a sua escolha.
- **Q24 entrega**: commits locais; push, APK e boletim só quando o dono pedir.

## 71a (dados, atualização e limpeza)
- `widget/LogicaWidget.kt` (regras puras), `ArmazemWidget.kt` (escolhas por widget, presas à conta), `ControladorWidget.kt` (acesso, busca, saída, prazo) e `TrabalhosWidget.kt` (WorkManager).
- Usa a mesma `SupabaseApi` do app: o token de renovação é de uso único e a trava contra renovação dupla vive nela.
- `CacheLocal` ganhou os itens do widget (tabela `widget_cache`, versão 2 do SQLite, cifrada; a passagem da 1 para a 2 mantém a cópia do feed). Só o mínimo: id do post, tipo, autor, até 140 caracteres, data e número de fotos.
- O banco devolve feed **vazio** a quem foi suspenso; por isso o perfil é conferido antes do feed.
- O prazo de 24 h tem um trabalho próprio que roda sem internet.

## 71b (aparência, configuração e toques)
- `widget/PainelWidget.kt` (Glance, botão "Atualizar" e receptor), `ConfigurarWidgetActivity.kt`, `DestinoWidget.kt` (toques), `WidgetsNaTela.kt` e `ui/ConfigWidgets.kt` (tela de configuração e seção "Widget na tela inicial" em Preferências, Aparência).
- Tela de bloqueio: `res/xml-v36/widget_feed_info.xml` com `home_screen|not_keyguard`; `res/xml/` é a versão dos Androids anteriores. Mudar os dois juntos.
- Prévia com pessoas e posts fictícios no Android 12 ou mais novo; antes disso a lista mostra só o ícone do app.
- Tocar num post pergunta sempre ao servidor (`abrirPostPorId(conferir = true)`), para não abrir a cópia de um post já apagado.

### Conferido no aparelho virtual (Android 16, tela inicial do Pixel, sem internet)
Prévia, adicionar pelo botão, configuração, dois widgets, conteúdo oculto, claro e escuro, letra grande, uma linha de altura, toques (post, título, "+"), vencimento, saída, outra conta e volta da mesma conta. O Android registrou a recusa da tela de bloqueio. **Não** conferido ali: busca real no servidor, suspensão, bateria e fabricantes diferentes.

### Limites conhecidos
- Pelo botão "Adicionar à tela inicial", quem cria o widget é o Android, e só depois o app abre a configuração (o Pixel não a abre sozinho). Cancelar nesse caminho deixa o widget na tela com "Toque para configurar", sem conteúdo.
- Entre configurar e a primeira busca terminar, aparece "Abra o e-Stagram para atualizar" por alguns segundos.
- "há 5 min" é calculado quando o widget é desenhado; por isso o topo mostra a hora da atualização.
- Mudar a configuração segurando o widget depende do Android 12 ou mais novo; antes, por Preferências.

## Rascunho do boletim (registrar só quando o APK for distribuído)
- Título do item: "Widget na tela inicial" (público `todos`).
- Texto: "No Android, veja os posts recentes direto na tela inicial. Adicione em Preferências, Widget na tela inicial, e escolha Geral ou Seguindo. Dá para ocultar o conteúdo."

## Pronto quando
- [x] 71a: testes de unidade (`WidgetTest`, 28) com servidor falso.
- [x] 71b: testes de unidade, lint e release compilado; conferido em aparelho virtual (Android 16, sem internet, conta e posts fictícios). Falta aparelho de verdade.
- [ ] Dono, no aparelho: lista em `docs/ANDROID-TESTES-PENDENTES.md`.
