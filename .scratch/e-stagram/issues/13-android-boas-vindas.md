# 13 — Android: onboarding de boas-vindas

Pedido do dono (16/12): só no Android; carrossel com "Pular", mostrado uma vez; assuntos: o que é o e-Stagram, posts/curtidas/menções, Instants, privacidade e avisos.

## Desenho
- 4 passos fixos em `boasvindas/Passos.kt` (texto nosso, nada do servidor), `TelaBoasVindas` com `HorizontalPager`, indicador de passo, "Pular" (some no último), "Próximo"/"Começar".
- Aparece na primeira abertura, antes do login. `BoasVindasPrefs` guarda só um booleano (`visto_v1`) em SharedPreferences privado (sem dado pessoal; fora do backup, `allowBackup=false`). Mudar o conteúdo de forma relevante: subir para `visto_v2`.
- Rever: botão "Ajuda" no topo do feed reabre o carrossel.
- Acessibilidade: cada passo anuncia "Passo x de y"; número e pontos são decorativos; cores só de tokens.
- O texto não promete o que o app ainda não faz (publicar, Instants e push no Android ainda não existem; o passo 4 diz que os avisos chegam ao app em breve). Atualizar os textos quando essas partes entrarem.

## Pronto quando
- [x] Compila (debug e release), testes de unidade (passos e navegação), lint
- [ ] Conferir no aparelho (dono): primeira abertura, Pular, Começar, rotação, tema escuro, TalkBack, "Ajuda" no feed
