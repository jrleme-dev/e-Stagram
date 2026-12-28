# 68 — Posts com tema (desenho aprovado em 28/12/2026, grill Q1 a Q19 aceitas)

Pedido do dono: o membro escolhe um tema ao publicar (Academia, Corrida, Natação, Churrasco, Carnaval…) e o post ganha animação e destaque do tema.

## Decisões
- **Quem**: qualquer membro ativo, opcional, em post comum (texto, imagem ou GIF). Post sem tema não muda.
- **Catálogo (fechado, 10)**: `academia` Academia, `corrida` Corrida, `natacao` Natação, `churrasco` Churrasco, `carnaval` Carnaval, `futebol` Futebol, `aniversario` Aniversário, `viagem` Viagem, `cafe` Café, `musica` Música. Artes vetoriais originais, sem marca, personagem nem logotipo de terceiros. Fonte única em `packages/design-tokens` (`temas-post.json` e `scripts/arte-temas-post.mjs`), gerada para web e Android; nunca editar `dist`.
- **O que muda**: só o cartão do post (moldura, motivo de fundo, selo com o nome do tema em texto). O app segue a paleta da data festiva; dentro do cartão vence o tema do post, e o motivo festivo de 48 px não aparece em post temático. Cor só por token semântico (a cor de cada tema vem do catálogo e é testada em contraste).
- **Animação** (revista em 28/12/2026 pelo protótipo `e-Stagram_Temas_de_Post` do dono): começa quando o cartão aparece na tela, dois ciclos de 1 a 2,15 s (atrasos de até 1 s por grupo; linhas do grafismo por dois ciclos de 2 s) e para na composição estática; sem repetição automática. Por isso não há mais loop nem teto de 2 animando ao mesmo tempo (`simultaneas` fica no catálogo só como referência). "Remover animações" (`data-quieto`) ou movimento reduzido do sistema: nada anima. Sem preferência nova e sem interruptor de admin na v1.
- **Layout** (protótipo do dono, `docs` do ticket): cartão com raio 23 px, fundo tingido a 6% da cor do tema, filete de 4 px e borda a 43%; avatar, nome e selo (ícone linear + nome do tema em texto, fundo 4%) à esquerda; à direita grafismo (muda com o assunto, 14% ou 29% de opacidade) e motivo animado de 86 px (66 px no celular); com menu de três pontos o motivo recua 44 px. Só texto: mensagem de 19 a 24 px em negrito; com foto: texto de 16 px e a foto do usuário sempre inteira (o tema nunca a substitui). Seletor do compositor: chips com texto e prévia do cartão. Id de tema desconhecido: post padrão.
- **Onde aparece**: em todo lugar em que o post aparece (Geral, Seguindo, perfil, detalhe).
- **Não aceitam tema**: post de Evento, aviso de Agenda e enquete (o banco recusa, na criação e na edição).
- **Banco**: coluna `post.tema` (texto, nula), validada por lista fixa (acrescentar tema = migration pequena). Teto de **3 aplicações de tema por pessoa em 24 h**, contando criar com tema e editar para pôr ou trocar tema (tirar não conta; apagar o post não devolve o teto). Validado no banco; o cliente só mostra a mensagem.
- **Compositor**: seletor "Tema (opcional)" com chips de texto ("Nenhum" marcado por padrão) e prévia viva do cartão; o autor troca ou tira o tema ao editar o post.
- **Apps antigos**: ignoram o tema e mostram o post comum.

## Fatias (parada em cada ponto)
| Fatia | Entrega | Parada |
|---|---|---|
| 68a | Catálogo dos 10 temas, artes, testes de contraste e prévia HTML (`dist/previa-temas-post.html`) | **Dono aprova o visual** |
| 68b | Banco: coluna, validação, teto, funções de criar/editar post, feeds devolvendo o tema, testes em transação revertida | Só na produção quando o dono pedir, com manutenção ligada |
| 68c | Web: seletor, cartão temático, selo, pausa fora da tela, rota de prévia com dados fictícios | Prévia |
| 68d | Android: o mesmo, mais testes unitários e checklist em `docs/ANDROID-TESTES-PENDENTES.md` | APK só quando o dono pedir |

Cada fatia segue o checklist de segurança (registro em `.scratch/e-stagram/seguranca.md`); o deploy leva boletim de novidades.

## Situação
- **68a (layout do protótipo do dono) pronta**: `temas-post.json`, `arte-temas-post.mjs` (motivo, grafismo, ícone do selo), gerador único `temas-post-gerar.mjs` (`dist/temas-post.css` e `dist/temas-post.generated.ts`), testes (`scripts/temas-post.test.mjs`, inclusive as razões de contraste publicadas no guia do protótipo). A prévia HTML provisória saiu: a prévia agora é a rota `/temas-post-previa` do app (só em `next dev` ou `PREVIEW_UI=1`).
- **68b (banco) pronta e APLICADA na produção em 28/12/2026 (manutenção ligada, advisors sem item novo além do esperado; boletim 2026.12.28.4; web deployado no mesmo dia)**: `supabase/migrations/20261228150000_post_tema.sql` (coluna `post.tema`, `private.tema_post_valido`, `post_tema_uso` com RLS e sem acesso do cliente, `publicar_post` e `editar_post` com tema opcional, `feed_posts` devolvendo `tema`). Testes `supabase/tests/post_tema.test.sql` rodaram na produção em transação revertida (TESTES_OK_REVERTIDO), nada sobrou. Aplicar só quando o dono pedir, com manutenção ligada (recria três funções em uso) e advisors depois.
- **68c (web) pronta**: `features/temas/` (catálogo, arte, casca animada, seletor, CSS), `PostCard` com tema, compositor (`FormPublicar`) e edição (`MenuPost`) com seletor, ações do servidor validando o id, prévia. Publicar com tema em produção exige a migration 68b antes (a função antiga não aceita `p_tema`).
- **68d (Android)**: feita em 28/12/2026 (commit local, sem APK e sem aparelho). `EstagramTemasPost`/`NoTema` gerados em `dist/TemasPost.kt` (mesma fonte da web); `ui/ArteTema.kt` desenha o motivo (2 ciclos ao aparecer, depois para; `movimentoPermitido()` respeita "Remover animações" e a escala do sistema; `TemasJaAnimados` evita repetir ao rolar de volta) e o grafismo (traço pontilhado corre 2 ciclos); `CartaoPost` (TelaFeed) monta o cartão com tema só para post comum; `ui/SeletorTema.kt` no compositor e no diálogo de edição; `publicar_post` manda `p_tema` e `editar_post` manda `p_mudar_tema`/`p_tema` só quando a pessoa mexeu. Diferenças aceitas em relação à web: o motivo ignora o `drop-shadow`, o easing é um smoothstep e o pivô é o centro da caixa do grupo. Testes: `TemasPostTest` (12). Checklist de aparelho em `docs/ANDROID-TESTES-PENDENTES.md`.
