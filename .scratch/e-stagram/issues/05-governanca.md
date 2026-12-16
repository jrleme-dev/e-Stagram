# 05 — Governança
Depende de: 04.
## Escopo
- Tabelas `denuncia` e `log_auditoria` com RLS.
- Denunciar post, comentário ou perfil com motivo; fila no painel do admin (web).
- Admin remove conteúdo, suspende e reativa membros, sempre com motivo e registro em `log_auditoria`.
- Desativação: bloqueia login e revoga sessões; conteúdo oculto por padrão; admin anonimiza ou apaga; membro pode pedir exclusão total.
## Pronto quando
- Testes SQL (só admin age; toda ação gera auditoria; membro suspenso perde acesso); E2E de denunciar.

## Status: pronto (15/12/2026)
- Banco: migrations `governanca` e `governanca_listar_arquivos_estado`; testes em `supabase/tests/governanca.test.sql` (TESTES_OK).
- Web: denunciar (post, comentário, perfil), `/admin/denuncias`, `/admin/membros`, `/admin/auditoria`, remoção direta de post pelo admin, `/configuracoes` real com "Excluir minha conta".
- Decisões do dono: anonimizar mantém posts e comentários ocultos; exclusão total pelo titular é imediata, confirmada com a senha.
- Detalhes de segurança em `seguranca.md` (seção da fatia 5).
