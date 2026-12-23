# 62. "Ver agora" não aplicava o tema (23/12/2026)

Pedido do dono: o botão "Ver agora" (Administração > Temas) não aplicava o tema.

## Diagnóstico
- O código atual (ticket 57) funciona: testado num navegador real (Chromium) com a tela de Temas montada com dados fictícios, em claro, escuro e com o tema desligado neste aparelho. "Ver agora" troca `data-festivo` no `<html>` e as cores mudam (`--bg-canvas` de `#fbf5f3` para `#fdf3f6` em Dia das Mães, e o escuro também); "Sair da prévia" volta ao tema do dia.
- A produção ainda está no deploy do ticket 55/56 (`36343f6`). Naquela versão o layout da Administração **não tinha o provedor do tema festivo**: o clique guardava a prévia, mas ninguém reaplicava o atributo na tela. O ticket 57 (commit `098b94d`) pôs o provedor no layout da Administração; ele só chega ao dono no próximo deploy (junto com as migrations 58, 60 e 61).
- Observação de uso: "Ver agora" na data que já é a do dia (hoje, Natal) não muda nada na tela; escolha outra paleta.

## Entrega
- Teste de regressão `apps/web/src/features/festivos/admin-previa.test.ts` (layout da Administração mantém `ProvedorFestivo` e `ScriptFestivo`; a prévia vale com o tema desligado no aparelho).
- Sem mudança de código de produção neste ticket; aguarda o deploy.
