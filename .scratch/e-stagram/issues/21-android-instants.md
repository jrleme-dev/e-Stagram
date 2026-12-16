# 21 — Android: Instants (visualização única)

Referência: `07-instants.md` (web). Sem migration nova.

## Escopo
- Tela Instants (ícone de câmera no topo, com bolinha quando há Instants para ver): tirar foto na hora com a câmera do sistema, legenda de até 100 caracteres, enviar aos seguidores mútuos, desfazer por ~10 s.
- Receber: lista "Para ver"; abrir chama `abrir_instant` (o banco marca como visto de forma atômica), baixa a imagem na memória por URL assinada de 30 s e mostra em tela cheia com `FLAG_SECURE` (sem print nem miniatura nos apps recentes).
- Reagir com emoji (lista fixa), denunciar e silenciar remetente.
- "Enviados por você": vistos de N e reações.
- Fora deste ticket: lista de silenciados e dessilenciar (vai para Configurações).

## Pronto quando
- lint e testes de unidade passam.
- Dono confere em aparelho: ver `docs/ANDROID-TESTES-PENDENTES.md`.
