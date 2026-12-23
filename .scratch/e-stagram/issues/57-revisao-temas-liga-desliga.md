# 57. Revisão dos temas festivos: ligar e desligar valem na hora (23/12/2026)

Problema relatado: desligar o tema funcionava, mas ativar um tema novo (data extra, religar) não aplicava.

## Causas encontradas
- **Web, Administração**: `/admin` não tinha o provedor do tema; "Desligar", "Criar data extra" e "Ver agora" não mudavam nada na própria tela (o `<html>` mantinha o tema que o servidor pintou pelo calendário do código).
- **Web, área logada**: o provedor guardava as exceções só no estado inicial; depois de `router.refresh()` o servidor reenviava as novas, mas elas eram ignoradas por até 5 minutos.
- **Web, "Ver agora"**: escrevia direto no `<html>` e era apagado pela próxima reaplicação (a cada minuto, ao voltar à aba ou ao mudar preferência).
- **Web, carregamento**: o servidor sempre pintava o tema do calendário do código; com a data desligada pela Administração, o tema aparecia por um instante antes de sumir.
- **Android**: depois de uma ação na Administração, só a tela relia as exceções; o tema do app só mudava na releitura de 6 horas (ou reabrindo o app).

## Correções
- Web: provedor também no layout de `/admin`; provedor acompanha as exceções reenviadas pelo servidor; prévia ("Ver agora") passa pelo mesmo caminho de aplicação (vale mesmo com o tema desligado no aparelho); script inline antes da primeira pintura (`ScriptFestivo`, paleta só de lista aprovada) aplica o tema já com as exceções e a preferência do aparelho.
- Android: depois de desligar, religar, criar ou remover data, o app relê as exceções na hora e reabre a decoração se o tema do dia mudou.

## Testes
`lib/festivos-script.test.ts` (6 casos) e `FestivosTest` (troca de tema na hora, decoração reabre, releitura sem mudança não reabre, preferência do aparelho continua mandando).
