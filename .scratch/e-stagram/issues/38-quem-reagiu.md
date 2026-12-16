# 38 — Ver quem reagiu (@) em posts e comentários

Pedido do dono. Clicar no resumo de reações (ex.: ❤️ 3 😂 1) abre "Quem reagiu": avatar, @usuário, nome e a reação de cada pessoa, com link para o perfil.

- Banco: `public.quem_reagiu(tipo, id, limite)` (membro ativo; post/comentário visível; só perfis ativos; máximo 100, mais recentes primeiro). Tabelas continuam sem acesso direto.
- Web: `features/interacoes/ListaReacoes.tsx`, action `quemReagiu`, resumo virou botão em `LikeButton.tsx`.
- Mudança de privacidade: antes só o total era público ("quem curtiu não é exposto"). Agora todo membro ativo vê quem reagiu. Decisão do dono em 16/12/2026.
- Android: não incluído.
