# 02 — Acesso: convite, cadastro, login, 2FA, termo, perfil
Depende de: 00, 01.
## Escopo
- Tabelas `perfil`, `convite`, `consentimento` com RLS. Convite por e-mail, uso único, expira em 7 dias, criado só pelo admin (função `security definer`).
- Cadastro só com convite válido; login e-mail e senha (mín. 8); 2FA obrigatória ao admin e opcional aos membros.
- Termo de uso e aviso de privacidade no primeiro acesso, com versão e data.
- @usuario: 3 a 20 caracteres, minúsculas, números e `_`, único sem distinguir caixa, troca a cada 30 dias.
- Perfil: nome, foto, bio até 160, cargo e setor livres. E-mail visível só ao admin.
## Pronto quando
- Testes SQL de RLS (convite inválido, expirado, reutilizado; membro não lê e-mail alheio); E2E de convite e cadastro.
