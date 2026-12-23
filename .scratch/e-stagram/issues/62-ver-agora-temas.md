# 62. "Ver agora" não aplicava o tema (23/12/2026)

Pedido do dono: o botão "Ver agora" (Administração > Temas) não aplicava o tema.

## Diagnóstico
- O código atual (ticket 57) funciona: testado num navegador real (Chromium) com a tela de Temas montada com dados fictícios, em claro, escuro e com o tema desligado neste aparelho. "Ver agora" troca `data-festivo` no `<html>` e as cores mudam (`--bg-canvas` de `#fbf5f3` para `#fdf3f6` em Dia das Mães, e o escuro também); "Sair da prévia" volta ao tema do dia.
- A produção ainda está no deploy do ticket 55/56 (`36343f6`). Naquela versão o layout da Administração **não tinha o provedor do tema festivo**: o clique guardava a prévia, mas ninguém reaplicava o atributo na tela. O ticket 57 (commit `098b94d`) pôs o provedor no layout da Administração; ele só chega ao dono no próximo deploy (junto com as migrations 58, 60 e 61).
- Observação de uso: "Ver agora" na data que já é a do dia (hoje, Natal) não muda nada na tela; escolha outra paleta.

## Entrega
- Teste de regressão `apps/web/src/features/festivos/admin-previa.test.ts` (layout da Administração mantém `ProvedorFestivo` e `ScriptFestivo`; a prévia vale com o tema desligado no aparelho).
- Sem mudança de código de produção neste ticket; aguarda o deploy.

## Segundo relato (23/12, 15:54), depois do deploy
O dono desligou o Natal e "religou" Ano Novo e Páscoa; as cores não mudaram. Conferido na auditoria: Natal desligado às 15:51 e Ano Novo religado às 15:52. Não é defeito: Ano Novo só vale de 28/12 a 01/01 e Páscoa na Semana Santa de 2027; "Religar" apenas tira a data da lista de desligadas, não a põe no ar fora do período. Com o Natal desligado, hoje fica sem tema (visual padrão), como projetado.
O texto da tela não deixava isso claro. Ajustes (sem migration): linha "No ar agora para todos: …", explicação de "Religar" e botão **Aplicar hoje** em cada data padrão (web e Android), que cria uma data extra só para hoje com a paleta escolhida (a extra vence a padrão; sem saudação, só cores; some sozinha amanhã; entra na auditoria como as demais extras).
