# Ticket 28: figurinhas em comentários e respostas (web + Android)

Análise: `docs/ANALISE-FIGURINHAS.md`. Decisões do dono (16/12/2026): só em comentários e respostas; **biblioteca comum** (guardar cada figurinha uma única vez, reutilizar); limite de 30 figurinhas criadas por pessoa, 20 criações por dia, 20 usos por hora. O som (ticket 29) segue depois, aceito: ≤3 s, só ao toque.

## Desenho
- `figurinha(hash unique, path = hash.webp, animada, bytes, criador_id, removido_em)`; arquivo em `figurinhas/<sha256>.webp` (balde privado, só WebP, até 500 KB; estática até 100 KB). Conteúdo igual = mesma figurinha (sem arquivo duplicado).
- `comentario.figurinha_id`; texto pode ficar vazio quando há figurinha.
- Funções: `figurinha_por_hash`, `registrar_figurinha`, `listar_figurinhas(minhas, cursor)`, `admin_remover_figurinha`; `comentar(..., p_figurinha_id)`, `listar_comentarios`/`listar_respostas` devolvem `figurinha_id/path/animada`.
- Web: processamento 100% no servidor (sharp): PNG/JPEG/WebP/GIF (estático ou animado) até 2 MB → WebP ≤512 px, sem metadados, ≤100 KB (animada ≤500 KB, ≤10 s, ≤100 quadros); o hash é calculado no servidor.
- Android: cria figurinha **estática** (WebP com transparência ≤100 KB); vê as animadas (anima no API 28+, primeiro quadro no 26–27, respeita "remover animações"). Criar animada/GIF: pelo site.

## Migration
`20261216180000_figurinhas.sql` + `supabase/tests/figurinhas.test.sql`. **Não aplicada** (dev inacessível; produção só com ordem do dono).
