# Ticket 31 — Emoji nos campos de digitação

Pedido do dono: "implementar emotion nos campos de digitação".
- Web: `features/emoji/SeletorEmoji.tsx` (botão 😊 + grade, insere no cursor, Esc/clique fora fecham) no comentário e na publicação.
- Android: `ui/SeletorEmoji.kt` (`BotaoEmoji`, folha com grade) no comentário e na publicação; o emoji entra no fim do texto (o campo não expõe o cursor).
- Lista fixa e local (sem biblioteca, sem rede). Sem mudança de banco.
