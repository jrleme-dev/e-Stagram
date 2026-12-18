# 46 — "Esqueceu sua senha?" na web (código de 6 dígitos por e-mail)

Pedido do dono (18/12). A primeira ideia, trocar a senha sem prova de identidade (só captcha), foi recusada: qualquer um tomaria qualquer conta. Decisão final do dono: o e-mail prova a posse, como na validação em duas etapas.

## Fluxo
1. Entrar → "Esqueceu sua senha?" → `/esqueci-senha`: informa o e-mail (resposta igual exista a conta ou não).
2. Mesma tela: código de 6 dígitos em seis caixas (o mesmo componente do 2FA). Acertando, abre uma sessão de recuperação de 15 minutos (amr `otp`) e vai para `/redefinir-senha`.
3. `/redefinir-senha`: Nova senha, Repita a nova senha, "Mostrar senha", botão "Alterar senha". Sem captcha (o código já valida). Conta com 2FA pede também o código do aplicativo. Ao salvar: senha trocada no Supabase Auth, todas as sessões derrubadas e volta para `/entrar?senha_alterada=1`.
O link antigo (`?token_hash=`) continua funcionando (o app Android usa o link no mesmo e-mail).

## Configuração do painel (dono)
- *Authentication → Email Templates → Reset Password*: incluir o código e manter o link, por exemplo:
  `<p>Seu código para criar uma nova senha no e-Stagram: <strong>{{ .Token }}</strong></p><p>Vale por pouco tempo. Se não foi você, ignore esta mensagem.</p><p>Ou abra: <a href="{{ .SiteURL }}/redefinir-senha?token_hash={{ .TokenHash }}&type=recovery">Criar nova senha</a></p>`
- *Authentication → Sign In / Providers → Email*: **OTP expiration = 900** (15 min) e OTP length 6.
- **SMTP próprio é obrigatório**: o SMTP padrão só envia à equipe da organização e com limite baixo.

## Segurança
Sem enumeração (pedido e código com resposta única); código vence e tem limite de verificações do Supabase Auth (por IP); sessão de recuperação de 15 min só serve para trocar a senha; sem redirecionamento aberto; troca derruba todas as sessões; sem mudança no banco. Residual: o limite de tentativas do código é o do Supabase (por IP); um limite por e-mail no banco exigiria migration (a pedido do dono).

## Android (mesmo comportamento)
"Esqueceu a senha?" → e-mail → "Confirme o código" (seis caixas, igual ao 2FA) → "Criar nova senha" (Nova senha, Repita, Mostrar senha; com 2FA pede também o código do aplicativo) → "Alterar senha" → volta à entrada com o aviso "Senha alterada". Usa `POST /auth/v1/verify` (type recovery), `PUT /auth/v1/user` e logout global. A sessão de recuperação fica só em memória (nunca vai para o armazém cifrado) e some ao sair da tela. Erros do servidor viram mensagens fixas (senha fraca, igual à atual, código inválido ou vencido). Testes: `RecuperacaoSenhaTest` (8 novos, 205 no total).
