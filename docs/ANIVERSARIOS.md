# Aniversários — documento técnico (ticket 69)

Aprovado pelo dono em 28/12/2026 (grill Q1 a Q15). Este documento descreve a **regra de negócio** e o **layout implementado** (web e Android). Quando algo aqui divergir de `docs/ESPECIFICACAO.md`, a especificação prevalece; o desenho e as decisões do ticket estão em `.scratch/e-stagram/issues/69-aniversarios.md`.

Estado em 28/12/2026: banco (69a), web (69b) e Android (69c) implementados e commitados localmente; o **novo layout (69d)** do protótipo do dono (estilo "Festa") está implementado em web e Android, também só localmente. **Migrations não aplicadas na produção, nada enviado ao GitHub, nada publicado**; o APK não foi gerado (o dono compila no aparelho).

---

## 1. O que o recurso faz

1. Cada pessoa pode informar, se quiser, **o dia e o mês** do próprio aniversário (sem ano).
2. A data é **privada**: só a própria pessoa e quem tem **seguimento mútuo** com ela a veem.
3. O menu **"Aniversariantes do mês"** lista, por dia, quem faz aniversário no mês escolhido (entre a própria pessoa e os mútuos).
4. No dia do aniversário, às **00:05 (Brasília)**, nasce no feed **Geral** um **cartão animado** ("Hoje é aniversário de {nome}"), com balões e confete. A animação toca **uma vez** para cada pessoa que o vê, e então o cartão fica parado.
5. Os mútuos recebem uma **notificação** dentro do app.

## 2. Regras de negócio

### 2.1 O dado
| Regra | Valor |
|---|---|
| Conteúdo | mês (1–12) e dia existente naquele mês; fevereiro aceita 29 |
| Obrigatório? | Não. Quem não informa não aparece em lugar nenhum |
| Quem preenche | Só a própria pessoa (o admin nunca preenche pela pessoa) |
| Onde se preenche | Popup do boletim do deploy, "Editar perfil" (web) / "Preferências" (Android), cadastro (só web, opcional) |
| Mudanças | No máximo **3 alterações em 30 dias**, contadas no banco. Repetir a mesma data e apagar não contam |
| 29/02 | Em anos não bissextos, comemora em **28/02** (`private.aniversario_data`) |
| Fuso | Sempre **Brasília**, para todos (`private.agenda_hoje()`) |
| Exclusão da conta | Anonimizar o perfil apaga a data, o histórico de alterações e as marcas do cartão (gatilho `perfil_aniversario_anonimizado`) |

### 2.2 Quem vê o quê
- **Data** (perfil, menu do mês, cartão, notificação): o próprio dono e seguidores mútuos (`private.sao_mutuos`). Quem não é mútuo recebe vazio, nunca um erro que revele que a data existe.
- **Suspensos e anonimizados** somem das listas e dos cartões.
- **Cartão**: cada pessoa vê o cartão apenas se for a aniversariante ou mútua de pelo menos uma das aniversariantes. No cartão agrupado, cada leitor vê **só os nomes que pode ver**; se não restar nenhum, o cartão some para ele.
- O cartão é protegido também no acesso direto: `post_select` e `private.post_visivel` exigem `private.aniversario_cartao_ok(id)`, o que impede um não mútuo de descobrir o cartão lendo `public.post`, curtindo, comentando ou listando reações.

### 2.3 O cartão do dia
- Gerado por **pg_cron** (`aniversario-cartoes`, 03:05 UTC = 00:05 BRT; reforço às 09:05 UTC, idempotente).
- **Um cartão por pessoa por ano** (`private.aniversario_ano`, que sobrevive à limpeza do post). Com **3 ou mais** aniversariantes no mesmo dia, sai **um cartão agrupado**.
- Texto fixo: "Hoje é aniversário de {nome}" (individual) ou "Aniversariantes de hoje" (agrupado) + "Deixe seu parabéns nos comentários."
- Reações e comentários liberados. Ninguém edita ou remove o cartão (gatilho `post_cartao_protegido`); a aniversariante pode **ocultar o próprio cartão** (`aniversario_ocultar_cartao`).
- **Exceção aprovada**: se a pessoa salva a data **de hoje**, o cartão nasce **na hora**, uma vez por ano, e é sempre individual.
- **Onde aparece**: Geral (só no dia da data) e detalhe do post. **Nunca** em "Seguindo" nem no perfil. Não é "meu post" (sem menu de autor).
- **Ciclo de vida**: sai do Geral à meia-noite; o job `aniversario-limpar` (06:40 UTC) apaga o post, com reações e comentários, 3 dias depois.
- **Animação**: ao aparecer pela primeira vez para a pessoa, duas passadas de 1,8 s e para; o estado `visto` fica no banco (`private.aniversario_cartao_visto`) e vale em web e Android. Com "Remover animações" ou movimento reduzido no sistema, o cartão já nasce parado.

### 2.4 Notificação
Tipo `aniversario` (valor novo do enum `tipo_notificacao`), texto "Hoje é aniversário de {nome}", para os mútuos ativos, **respeitando `instant_silenciado`**. A aniversariante não recebe nada especial. Sem push. Toque abre o cartão.

### 2.5 Pergunta no boletim
O popup mostra "Preencha sua data de aniversário" apenas quando (a) o boletim tem um item cujo título é exatamente **"Aniversários"** e (b) a pessoa ainda não informou a data. Fechar ou "Agora não" conta como lido e a pergunta nunca volta.

## 3. Banco (69a)

Migrations (nesta ordem; o valor de enum precisa estar commitado antes de ser usado):
1. `20261228160000_aniversarios_enum.sql`: `alter type public.tipo_notificacao add value 'aniversario'`.
2. `20261228160100_aniversarios.sql`: tudo o mais.

**Tabelas** (todas em `private`, RLS ligada, sem política, `revoke all` de `anon`/`authenticated`):
`aniversario` (perfil, mês, dia), `aniversario_alteracao` (para o teto), `aniversario_ano` (um cartão por ano), `aniversario_cartao`, `aniversario_cartao_pessoa` (com `oculto`), `aniversario_cartao_visto`.

**Funções públicas** (`security definer`, `search_path` vazio, chamador validado dentro da função, `execute` só para `authenticated`):

| Função | Papel |
|---|---|
| `aniversario_definir(mes, dia)` | grava a data; valida formato; trava por pessoa (advisory lock); teto de 3/30 dias; cartão na hora se for hoje |
| `aniversario_remover()` | apaga a data e oculta o cartão do ano |
| `aniversario_do_perfil(perfil)` | devolve a data só para a própria pessoa ou mútuo |
| `aniversariantes_do_mes(ano, mes)` | lista do mês (2020–2100), até 200 linhas, com atalho para o cartão de hoje |
| `aniversario_marcar_visto(post)` / `aniversario_ocultar_cartao(post)` | estado da animação e ocultar |
| `feed_posts(...)` | ganha a coluna `aniversario jsonb` (`dia`, `visto`, `pessoas[{id, usuario, nome, avatar_path, eu}]`) |
| `posts_novos(...)` | não conta o cartão onde ele não aparece (Seguindo) nem para quem não o vê |

**Internas** (sem `execute` para ninguém): `aniversario_data`, `aniversario_criar_cartao`, `aniversario_gerar_cartoes`, `aniversario_limpar`, `post_cartao_protegido`, `aniversario_limpar_dados_membro` e `aniversario_do_cadastro`.

**Cadastro**: o formulário envia `aniversario_mes` e `aniversario_dia` nos metadados do `signUp`. O gatilho `zz_aniversario_do_cadastro` (depois de `cadastro_validar` e `cadastro_concluir`) valida, grava em `private.aniversario` e **apaga as duas chaves** de `auth.users.raw_user_meta_data`. Qualquer falha é engolida: data inválida nunca derruba o cadastro.

**Códigos de erro novos**: `aniversario_invalido`, `limite_aniversario` (reaproveita `sem_permissao`, `alvo_nao_encontrado`, `post_nao_encontrado`).

**Testes**: `supabase/tests/aniversarios.test.sql` (anônimo, membro, suspenso, mútuo e não mútuo; IDOR; teto; 29/02; agrupamento; limpeza; cadastro; `posts_novos`). Rodou na produção **somente em transação revertida** (`TESTES_OK_REVERTIDO`), sem resíduo conferido depois. Única adaptação: o literal `'aniversario'` do tipo da notificação foi trocado por um valor de enum já existente (`'agenda'`) porque o enum novo ainda não existe na produção; o valor real é exercitado quando a migration do enum for aplicada.

## 4. Layout implementado (69d, protótipo do dono)

Só o estilo **"Festa"** do protótipo entrou no produto; "Aurora" e "Pôr do sol" eram apenas avaliação e não existe preferência de estilo. Os seletores de estilo e de cenário da prévia ficaram de fora. Só tokens semânticos, nenhuma cor literal nos componentes. Violeta = `--brand-c2`, rosa = `--brand-c3`, ciano = `--brand-c1`; o **ouro decorativo** é o token novo `brand.festaOuro` (`tokens.json`, gera `--brand-festa-ouro` e `EstagramBrand.festaOuro`), usado só na arte (confete e balões) e nunca para texto ou estado.

### 4.1 Cartão do dia (feed Geral e detalhe)

```
┌──────────────────────────────────────────┐   fundo: brilho violeta no topo + borda 30% violeta
│  ▬   ▬        ▬     ▬        ▬     ▬     │   confete 7×15 na faixa de 72 px de cima
│   ◌◌◌          ( MS )                    │   anéis de parede (20% de opacidade)
│      Hoje é aniversário de Maria Souza   │   rosto 96 px com anel de 3 px + folga
│      Deixe seu parabéns nos comentários. │
│        [ Ocultar meu cartão ]            │   só para a aniversariante, com confirmação
│  ●    ●                        ●    ●    │   4 balões 34×56 na faixa de 44 px de baixo
└──────────────────────────────────────────┘
```
- **Agrupado**: até 6 rostos de 56 px com anéis alternando violeta, rosa e ciano, título "Aniversariantes de hoje" e os nomes (links na web; **texto puro no Android**). O tipo (individual ou grupo) vem do servidor, mesmo que o leitor veja só um nome.
- **Animação**: começa quando o cartão **entra na tela** pela primeira vez (web: `IntersectionObserver`; Android: ao compor), toca **duas passadas de 1,8 s** e para (não é loop). Antes disso, confete e balões ficam escondidos. "Remover animações" e movimento reduzido têm prioridade e o cartão nasce parado. O estado `visto` é do banco e vale nas duas plataformas.
- **Ocultar meu cartão** pede confirmação: "Ocultar meu cartão?" ("O cartão deste ano ficará oculto e não voltará se você cadastrar a data novamente.", Cancelar / Ocultar cartão).
- Sem menu de três pontos nem nome do autor; o rodapé de reações e comentários é o do post comum. Arte decorativa fora da acessibilidade, título como cabeçalho, alvos de 48 dp.

### 4.2 Menu "Aniversariantes do mês"
- **Web**: `/aniversarios?mes=AAAA-MM` (regex, 2020–2100). **Android**: item no menu do avatar, tela por cima das abas.
- Cabeçalho "Aniversariantes do mês" + "Veja quem comemora com você em {mês}." e o botão **Meu aniversário**.
- **Resumo de hoje** (só no mês atual, só com gente visível hoje, e quando o filtro de dia está vazio ou em hoje): mesma arte, **parada**, kicker "Hoje, 28 de dezembro", rostos, "Hoje é aniversário de X" ou "N aniversariantes hoje" e **Ver cartão** (um cartão) ou **Ver cartões de hoje** (vários). **Nunca consome a marca de "visto"** do cartão.
- **Lista**: título do mês (ou do dia filtrado, com **Limpar**); cada linha tem ícone de data (dia + "dez"; "hoje" em destaque; dia repetido não repete o ícone), avatar, nome em negrito, "(você)", @usuário e **Ver cartão** (hoje) ou seta para o perfil. Estado vazio: "Nenhum aniversário neste mês" com o botão Meu aniversário.
- **Calendário**: D S T Q Q S S; só dias com aniversário são botões (com ponto); hoje preenchido, dia escolhido com contorno; setas de mês; legenda "Aniversário" / "Hoje" ou link **Mês atual**. Na web fica na lateral (a partir de 780 px) e abaixo disso abre numa folha "Escolher dia e mês"; no Android é sempre uma folha "Escolher mês" (dias com 48 dp). O **filtro por dia é feito no cliente** sobre a lista que o banco já autorizou; nada vai para URL, storage ou log.
- **Sua privacidade**: "Só você e seus seguidores mútuos veem a data." e botão **Adicionar/Editar minha data**. Na web abre uma janela com o mesmo campo de data e as mesmas ações do servidor (atalho; o lugar "oficial" continua sendo Editar perfil). No Android leva a Preferências.
- Quem não tem permissão e quem não informou a data são indistinguíveis; sem gente visível o resumo some inteiro.

### 4.3 Campo de data
Selects **Dia** e **Mês** (rótulos em negrito), nota com cadeado "Só dia e mês. Só você e seus seguidores mútuos veem a data.", linha de estado "Até 3 alterações em 30 dias. Apagar não conta.", **Salvar data** (ícone de check) e **Apagar data** (estilo de perigo, com confirmação "Apagar data?"). Trocar para um mês menor limpa o dia e mostra "Escolha um dia válido para o mês selecionado."
- **Popup do boletim** (web e Android): "Preencha sua data de aniversário"; o botão principal vira **"Agora não"**; salvar mantém o popup aberto.
- **Editar perfil** (web) / **Preferências** (Android): "Aniversário (opcional)".
- **Cadastro** (só web): "Você pode deixar os dois campos vazios."; só um dos dois, ou data inexistente, mostra erro.
- **Perfil**: linha "Aniversário: 15 de março" (1º de março no dia 1), só para a própria pessoa e mútuos.

## 5. Segurança (checklist do projeto)
1. **Acesso**: RLS nas 6 tabelas, `post_select` estendida, funções com `search_path` vazio e chamador validado; testado como anônimo, membro, suspenso, mútuo, não mútuo e admin; sem IDOR por id de post/perfil.
2. **Sessão/cadastro**: data do cadastro vai por gatilho que nunca derruba o cadastro e não mantém cópia em `auth.users`.
3. **Entrada/saída**: formato validado no servidor e no banco; parâmetros do menu parseados por regex; nomes só como texto, sem `dangerouslySetInnerHTML`; linhas fora do formato descartadas no Android.
5. **Abuso**: teto de 3 mudanças/30 dias; lista do mês limitada a 200; um cartão por pessoa por ano; limpeza diária.
6. **Configuração**: nada em URL além de AAAA-MM, nada em storage; mensagens de erro fixas.
7. **Dependências**: `npm audit --omit=dev`: 0 vulnerabilidades; nenhum pacote novo.
8. **LGPD**: dado opcional e mínimo (sem ano), visível a poucos; apagado ao anonimizar; sem cópia em log.
9. **Auditoria**: não há ação administrativa no recurso (o admin não edita a data de ninguém).

## 6. Limitações conhecidas
- No cartão agrupado o autor do post é a primeira pessoa; se ela for suspensa, o cartão some para todos.
- Apagar a data oculta o cartão do ano; cadastrar de novo no mesmo ano não o reexibe.
- Mudar a data depois de já ter ganhado o cartão do ano não gera segundo cartão.
- O cartão gerado na hora é sempre individual.
- A contagem de "publicações" do perfil, que conta `post` por RLS, inclui o cartão para a própria pessoa e para mútuos.
- Android: não há cadastro no app (data do cadastro só na web); nomes e avatares do cartão não são links para o perfil (o caminho para o perfil é o menu do mês); a animação usa Canvas próprio com as mesmas posições da web, mas sem o brilho dos balões idêntico pixel a pixel; "Ver cartões de hoje" (vários cartões) volta ao feed.
- Validações que dependem de aparelho ou navegador real e ainda não foram feitas: 320 px, leitor de tela, zoom 200%, tema escuro no Android, letra grande. A web foi conferida em prévia (1440, 390 e 320 px).

## 7. Como colocar no ar (somente quando o dono pedir)
1. Manutenção ligada.
2. Aplicar `20261228160000_aniversarios_enum.sql` e depois `20261228160100_aniversarios.sql`.
3. Advisors de segurança e de performance; tratar o que aparecer.
4. Inserir o **boletim** com um item de título exatamente **"Aniversários"** (para o popup pedir a data), registrando a auditoria `boletim_publicado`.
5. `git push` e deploy do web; aguardar READY.
6. Manutenção desligada; conferir `/aniversarios`, o campo no popup e o cron (`cron.job`: 3 jobs novos).
7. Só então distribuir o APK, depois de passar o checklist `docs/ANDROID-TESTES-PENDENTES.md` (seção Ticket 69).
