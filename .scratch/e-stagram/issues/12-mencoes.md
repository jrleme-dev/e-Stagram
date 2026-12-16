# 12 — Menções (@usuario) em posts

Pedido do dono (era "fora da v1"; aprovado). Ao escrever `@usuario` no post, o app sugere pessoas (quem eu sigo primeiro) e a pessoa marcada é avisada.

## Análise de viabilidade: marcar quem não sigo
Viável, com limites. Riscos e respostas:
- **Spam/assédio** (marcar estranhos em massa): máximo de **5 pessoas por post** e **30 marcações novas por dia por autor** (banco, com trava por autor); um aviso por pessoa e por post (editar não reenvia); o texto do push nunca traz conteúdo.
- **Enumeração de membros** pelo autocompletar: já existe diretório de pessoas para qualquer membro (fatia 5); a sugestão só devolve `usuario` e `nome` de perfis ativos (nunca e-mail nem id), no máximo 8 por consulta, por prefixo, 120 consultas por minuto por pessoa.
- **Quem não quer ser marcado**: preferência própria "Menções" no push (o sino continua). Bloquear/silenciar pessoas não existe na v1: fica como evolução.
- **Suspenso/inexistente**: ignorados no registro, na sugestão e no link.

## Desenho
- Enum `mencao` em `tipo_notificacao` (migration própria `mencoes_enum`).
- `post_mencao` (RLS, sem política nem privilégio). `private.extrair_mencoes` (regex igual à do cliente) e `private.registrar_mencoes`, chamada por `publicar_post` e `editar_post`: valida no banco, aplica os limites, cria a notificação `mencao` (índice único destinatário+post) e atualiza a lista de marcados ao editar (sem reavisar quem já foi avisado).
- RPCs: `sugerir_mencoes(q)`, `mencoes_de_posts(ids)` (só ativos, posts não removidos), `push_definir_preferencias` com 5º parâmetro, `push_estado`/`push_preparar`/gatilho com o tipo novo.
- Web: `features/mencoes/*` (parser, ação de sugestão, componente de texto que vira `Link` só para quem o banco confirmou, sem HTML bruto), combobox acessível no formulário de publicar, frase no sino, opção "Menções" nas notificações do aparelho.

## Pronto quando
- [x] Migrations `mencoes_enum`, `mencoes`, `mencoes_sugerir_volatil` + `supabase/tests/mencoes.test.sql` (TESTES_OK)
- [x] Unidade (42) e E2E `mencoes.spec.ts` (sugestão por teclado, link, sino, axe, HTML/SQL inertes)
- [x] Advisors, `npm audit`, lint/typecheck/build
- [x] Push de menção em celular real confirmado em 16/12
- [x] `push_web.test.sql` reexecutado após a mudança de aridade (TESTES_OK, 16/12)

Segurança: `.scratch/e-stagram/seguranca.md`, seção "Verificado na fatia 12".
