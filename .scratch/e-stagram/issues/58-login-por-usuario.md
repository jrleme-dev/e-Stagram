# 58. Entrar pelo e-mail ou pelo @usuário (23/12/2026)

Pedido do dono: "poder logar pelo e-mail ou usuário @".

## Decisão de desenho
O e-mail é dado privado (só o admin vê). Uma função aberta que traduz @usuário em e-mail vazaria o e-mail de todos. Por isso `public.email_do_login(p_usuario, p_senha)` (anon e authenticated, `security definer`, `search_path` vazio) **confere a senha** (bcrypt, o mesmo hash do Auth) e só então devolve o e-mail da própria conta; usuário inexistente, senha errada e bloqueio devolvem nulo, com tempo parecido (hash fictício de mesmo custo). Depois o cliente entra pelo Auth com o e-mail devolvido: confirmação de e-mail, 2FA e bloqueios seguem valendo. Não precisa de `service_role` nem de segredo novo.
- Limite: 10 erros por @usuário em 15 minutos (só contas existentes entram na tabela `private.login_tentativa`); acerto zera. O login por e-mail segue disponível durante o bloqueio.
- Mensagem única na web e no Android: "E-mail, usuário ou senha incorretos."

## Web e Android
Campo "E-mail ou @usuário" (o @ é opcional); a web e o app classificam o texto (e-mail se tiver @ no meio; senão usuário válido). Android: `Validacao.identificador`, `SupabaseApi.emailDoLogin`.

## Testes
`supabase/tests/login_por_usuario.test.sql` (transação revertida), `validacao.test.ts`, `OfflineEAcessoTest` (resolve e entra; erro igual sem chamar o Auth; inválido não sai do aparelho).

## Ordem de publicação
Aplicar a migration `20261223180000_login_por_usuario.sql` **antes** do web novo (o web novo chama a função). O app Android novo precisa de APK.
