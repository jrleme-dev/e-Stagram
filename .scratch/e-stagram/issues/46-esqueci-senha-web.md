# 46 — "Esqueceu sua senha?" na web

O app Android já pedia a recuperação (ticket 14); a web só tinha a página `/redefinir-senha`. Agora a tela de entrada tem o link "Esqueceu sua senha?" → `/esqueci-senha` (pública): pede o e-mail, chama `resetPasswordForEmail` no servidor e mostra sempre a mesma resposta (exista a conta ou não; só o limite de envios do Auth aparece). O link do e-mail leva a `/redefinir-senha` (token gasto só no envio; conta com 2FA pede o código; trocar derruba todas as sessões).

Segurança: sem enumeração de contas, e-mail validado no servidor, limite de envios do Supabase Auth, sem redirecionamento aberto (rota fora de `destinoSeguro`), sem mudança no banco.

Depende de configuração do painel (ver `docs/PRODUCAO.md`, ticket 14): modelo "Reset Password" com `/redefinir-senha?token_hash={{ .TokenHash }}&type=recovery`, Site URL e **SMTP próprio** (sem ele o e-mail só chega à equipe da organização).
