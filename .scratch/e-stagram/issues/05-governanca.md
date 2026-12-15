# 05 — Governança
Depende de: 04.
## Escopo
- Tabelas `denuncia` e `log_auditoria` com RLS.
- Denunciar post, comentário ou perfil com motivo; fila no painel do admin (web).
- Admin remove conteúdo, suspende e reativa membros, sempre com motivo e registro em `log_auditoria`.
- Desativação: bloqueia login e revoga sessões; conteúdo oculto por padrão; admin anonimiza ou apaga; membro pode pedir exclusão total.
## Pronto quando
- Testes SQL (só admin age; toda ação gera auditoria; membro suspenso perde acesso); E2E de denunciar.
