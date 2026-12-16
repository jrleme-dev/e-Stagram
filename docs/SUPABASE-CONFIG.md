# Configuração do projeto Supabase (produção) feita no painel

O que não dá para versionar em migration e precisa ser conferido no painel (Authentication):

1. **Sign In / Providers → Email**: manter e-mail e senha ligados. O cadastro público pode ficar ligado: o banco rejeita qualquer conta sem convite (gatilho em `auth.users`). **Confirm email**: desligar enquanto não houver SMTP (o convite com token já prova a posse do link). Religar quando houver SMTP próprio.
2. **Multi-Factor (MFA)**: TOTP ligado (enroll e verify). Sem isso o admin não alcança `aal2`.
3. **URL Configuration**: Site URL e Redirect URLs com o domínio da Vercel e `http://localhost:3000`. Sem curingas amplos.
4. **Providers**: desligar todos os outros (Google, etc.) e *Anonymous sign-ins*.
5. **Rate limits** (Authentication → Rate Limits): manter os padrões ou mais restritos.
6. **Proteção contra senha vazada**: só no plano Pro.

## Primeiro administrador

No **SQL Editor** do projeto (papel `postgres`), troque o e-mail pelo seu e rode uma vez:

```sql
select private.criar_convite_inicial_admin('SEU_EMAIL_AQUI', 'junior.leme');
```

O resultado é o token. Abra `https://<seu-domínio>/convite/<token>` (ou `http://localhost:3000/convite/<token>`), crie a conta com o mesmo e-mail e configure o 2FA. O token não deve passar por chat nem ser salvo em arquivo. Vale por 7 dias; se expirar, rode de novo (revoga o anterior).
