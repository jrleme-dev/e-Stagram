# 56. Convite por link, sem e-mail (23/12/2026)

Pedido do dono: o admin gera um link, envia à pessoa, e ela preenche o e-mail e faz o cadastro, sem o admin precisar do e-mail. Decisões aprovadas:
- **Link de uso único, expira em 7 dias** (cargo, setor e @usuário reservado seguem opcionais). Revogar e reemitir continuam.
- **A conta entra direto**: o e-mail digitado pela pessoa é gravado no convite quando ele é usado (o admin vê no painel). Como o Auth exige confirmar o e-mail, o endereço continua sendo comprovado pela confirmação. O e-mail só pode estar em uma conta (unicidade do Auth).

## Banco (`20261223170000_convite_por_link.sql`)
`convite.email` aceita nulo; `criar_convite(p_email default null, ...)` (nulo ou vazio = por link); `cadastro_validar` só confere o e-mail quando o convite o tem (senão valida formato); `cadastro_concluir` grava o e-mail de quem usou. Convites antigos continuam como estão. `pre_cadastro` devolve `email` nulo para link. Mesmas respostas neutras para token inválido/usado/expirado/revogado. Limite de 20 convites por dia por admin continua.

## Web e Android
- Web: o painel gera "link de convite" sem campo de e-mail (lista mostra "Link sem e-mail" e, depois do uso, o e-mail de quem usou); a página `/convite/<token>` pede "Seu e-mail" e "Confirmar e-mail" (para não queimar o link por erro de digitação). Convite antigo continua mostrando o e-mail fixo.
- Android (painel de convites do admin): diálogo "Novo link de convite" sem e-mail; lista mostra "Link sem e-mail".

## Testes
`supabase/tests/convite_por_link.test.sql` (novo; transação revertida). `AdminTest` (corpo sem `p_email`).

## Ordem de publicação
Aplicar a migration **antes** do web novo (o web envia `p_email: null`, que a função antiga rejeitaria).
