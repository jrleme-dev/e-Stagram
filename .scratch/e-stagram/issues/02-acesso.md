# 02 — Acesso: convite, cadastro, login, 2FA, termo, perfil
Depende de: 00, 01.
Status: **banco pronto e testado; telas prontas; falta validar o fluxo ponta a ponta no ambiente real (Vercel + Supabase dev) e o E2E automatizado.**

## Escopo
- Tabelas `perfil`, `convite`, `consentimento`, `documento_legal`, `log_auditoria` com RLS. Convite preso ao e-mail, uso único, expira em 7 dias, criado só pelo admin (função `security definer`, `aal2`, limite de 20 por dia). Token de 256 bits; só o hash é guardado.
- Cadastro só com convite válido (barrado por gatilho em `auth.users`); login e-mail e senha (mín. 8); 2FA TOTP obrigatória ao admin e opcional aos membros.
- Termo de uso e aviso de privacidade (versão e data) aceitos no cadastro; registrados em `consentimento`.
- @usuario (revisado): 3 a 30 caracteres, minúsculas, números, `_` e `.`; único; troca a cada 30 dias; nomes de sistema reservados; convite pode reservar um @usuario (o admin usa `junior.leme`).
- Perfil: nome, foto, bio até 160, cargo e setor livres. E-mail visível só ao admin.
- Web: `/entrar`, `/convite/[token]`, `/2fa`, `/2fa/configurar`, `/termos`, `/privacidade`, `/admin/convites`; proxy com CSP nonce e guarda de rotas; sessão só no servidor (cookies HttpOnly).

## Pronto quando
- [x] Testes SQL de RLS e do gatilho de cadastro (`supabase/tests/acesso.test.sql`, rodado no dev em transação revertida).
- [x] Testes unitários de validação e de redirecionamento seguro; axe WCAG 2.2 AA limpo nas telas públicas.
- [x] Fluxo real: primeiro admin (convite via SQL Editor), cadastro e 2FA do admin validados pelo dono na Vercel em 15/12/2026.
- [x] E2E automatizado de convite e cadastro (`apps/web/e2e`, Playwright, 5/5 contra o Supabase dev). Achou e corrigiu o vazamento do token em `raw_user_meta_data`. Ainda fora da CI.
- [ ] Criar membro pelo painel `/admin/convites` ponta a ponta (a tela existe; falta o dono exercitar na Vercel).
- [ ] Tela de perfil inicial (foto, bio, cargo, setor) e ativação/desativação de 2FA pelo membro: vão com a fatia 3 (perfil).
