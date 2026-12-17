# 43 — Enquetes em posts (web; Android em seguida)

Pedido do dono (17/12/2026). Aprovado fora da v1.

## Regras
- Post de texto (a pergunta) + 2 a 4 opções de até 40 caracteres; duração 1 h, 6 h, 1 d, 3 d ou 7 d. Enquete e imagens são excludentes.
- Um voto por pessoa; pode trocar enquanto aberta. Voto anônimo (nem o admin vê quem votou).
- Resultado só depois de votar, ao encerrar ou para o autor. Tudo decidido no banco.

## Banco (`20261217100000_enquetes.sql`, aplicada na produção)
Tabelas `enquete`, `enquete_opcao`, `enquete_voto` (RLS ligada, sem política, sem grants); funções `publicar_post_com_enquete`, `enquetes_dos_posts`, `votar_enquete` e `private.enquete_json`. Teste: `supabase/tests/enquetes.test.sql` (transação revertida).

## Web
`features/enquetes/` (tipos + teste, dados, ações, `EnqueteCard`, `CriarEnquete`), integração em `PostCard`, `FormPublicar`, `publicar/acoes.ts` e feed. Cliente tolerante: se o RPC falhar, o post aparece sem enquete.

## Junto neste commit
Menções em gradiente roxo→azul (`--border-gradient`).

## Pendente
Android (cartão, criação, testes, APK 0.4.0).
