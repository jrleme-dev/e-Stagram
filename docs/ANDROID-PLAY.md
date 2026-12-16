# Do app Android ao teste interno no Google Play

Roteiro do **dono**. Os passos de produção do Supabase e da Vercel estão detalhados em `docs/PRODUCAO.md`; aqui está a ordem completa e a parte do Android. O desenvolvimento nunca aplica nada em produção sem você pedir.

## 1. Criar o projeto Supabase de produção (resumo; detalhes em PRODUCAO.md §1 e §2)

1. Painel do Supabase → **New project** (projeto novo, nunca o DEV `fcobditnjyivfesshxio`). Região mais próxima (São Paulo), senha forte do banco guardada em gerenciador de senhas.
   - O plano **Pro** é recomendado (backups diários, projeto não pausa, proteção contra senha vazada). Sem Pro: o projeto pausa após 7 dias sem uso e não há backup diário; use só para um teste pequeno e ligue o backup semanal do repositório (`docs/BACKUP.md`).
2. **Migrations**: aplicar as 25 de `supabase/migrations` na ordem (SQL Editor, uma por vez). Se preferir, me diga "aplique as migrations no projeto de produção `<ref>`" e eu aplico pelo conector, com os advisors depois.
3. Baldes `posts`, `instants`, `avatares` privados; Edge Functions `limpar-instants` e `enviar-push` (Verify JWT desligado) e os segredos do Vault, como em PRODUCAO.md.
4. **Authentication**: e-mail/senha ligado, MFA TOTP ligado, cadastro público desligado, **Site URL** = domínio da Vercel de produção, modelo de e-mail "Reset Password" e **SMTP próprio** (sem SMTP o link de "Esqueceu a senha?" não chega aos membros).
5. Criar o primeiro admin pelo convite inicial (PRODUCAO.md, seção do primeiro admin) e ativar o 2FA dele.
6. **Vercel (web)**: variáveis de Production com a URL e a chave **publicável** do projeto novo; domínio final no ar com `/privacidade`, `/termos` e `/convite/...` funcionando.
7. Anote duas coisas do projeto novo (Settings → API): a **URL** (`https://<ref>.supabase.co`) e a chave **publishable** (`sb_publishable_...`). Elas são públicas. A `service_role` **nunca** entra no app.

## 2. Chave de assinatura (uma vez só)

O Google Play assina o app para as pessoas (Play App Signing). Você assina o envio com uma **chave de upload**:

```
keytool -genkeypair -v -keystore e-stagram-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
```
- Guarde o arquivo `.jks` e as senhas **fora do repositório**, com cópia em local seguro (gerenciador de senhas ou cofre). Se perder a chave de upload, é possível pedir reset ao Google, mas dá trabalho.
- Crie `apps/android/keystore.properties` (ignorado pelo git; nunca comite):
```
storeFile=C:/caminho/seguro/e-stagram-upload.jks
storePassword=...
keyAlias=upload
keyPassword=...
```

## 3. Gerar o pacote (AAB)

Na raiz do projeto, depois do `git pull`:
```
npm ci
npm run build -w packages/design-tokens
cd apps/android
./gradlew :app:bundleRelease -Pestagram.supabaseUrl=https://<ref>.supabase.co -Pestagram.supabaseChavePublicavel=sb_publishable_... -Pestagram.versionCode=1 -Pestagram.versionName=0.1.0
```
(No Windows use `gradlew.bat`.) O arquivo sai em `apps/android/app/build/outputs/bundle/release/app-release.aab`.
- O Gradle **recusa** gerar release apontando para o DEV ou sem chave de assinatura.
- A cada novo envio ao Play, aumente o `versionCode` (2, 3, ...).
- Em vez de `-P`, você pode pôr `estagram.supabaseUrl`, `estagram.supabaseChavePublicavel` e `estagram.versionCode` em `~/.gradle/gradle.properties` (arquivo da sua máquina, fora do repositório).

## 4. Play Console: teste interno

1. **Criar app**: nome `e-Stagram`, idioma pt-BR, app (não jogo), gratuito.
2. **Painel → Configurar o app**: política de privacidade (URL da web), acesso ao app (restrito, com conta de teste), anúncios (não), classificação de conteúdo, público-alvo (18+), segurança dos dados, exclusão de conta, categoria e contato. As respostas prontas estão em `apps/android/play/ficha-da-loja.md`.
3. **Ficha principal**: textos, ícone 512, gráfico 1024×500 e pelo menos 2 capturas de tela (arquivos em `apps/android/play/`; capturas você tira no celular).
4. **Teste → Teste interno → Criar versão**: ativar o **Play App Signing**, subir o `.aab`, nome da versão (ex.: `0.1.0 (1)`), notas da versão.
5. **Testadores**: criar uma lista com os e-mails (contas Google) dos convidados, salvar, e copiar o **link de aceite** (opt-in) para enviar a eles. Teste interno aceita até 100 pessoas e **não** exige revisão longa; a versão fica disponível em minutos.
6. Cada testador abre o link no celular com a conta Google convidada, aceita e instala pela Play Store.

Lembrete: o Google exige, para contas pessoais **novas**, 12 testadores por 14 dias em teste **fechado** apenas para liberar a **produção** pública. Teste interno não tem essa exigência.

## 5. Antes de convidar gente real

- [ ] Projeto de produção criado, migrations e advisors ok, Auth configurado (itens acima).
- [ ] Site de produção no ar e `/privacidade` abrindo sem login.
- [ ] Você mesmo instalou o app pelo link interno, entrou, viu o feed com imagens, testou "Esqueceu a senha?" (o e-mail chega) e o modo avião.
- [ ] Convites reais gerados pelo admin da produção (nunca reaproveite contas do DEV).
- [ ] Conta de teste para o revisor do Google criada.
