# 68 — Posts com tema (desenho aprovado em 28/12/2026, grill Q1 a Q19 aceitas)

Pedido do dono: o membro escolhe um tema ao publicar (Academia, Corrida, Natação, Churrasco, Carnaval…) e o post ganha animação e destaque do tema.

## Decisões
- **Quem**: qualquer membro ativo, opcional, em post comum (texto, imagem ou GIF). Post sem tema não muda.
- **Catálogo (fechado, 10)**: `academia` Academia, `corrida` Corrida, `natacao` Natação, `churrasco` Churrasco, `carnaval` Carnaval, `futebol` Futebol, `aniversario` Aniversário, `viagem` Viagem, `cafe` Café, `musica` Música. Artes vetoriais originais, sem marca, personagem nem logotipo de terceiros. Fonte única em `packages/design-tokens` (`temas-post.json` e `scripts/arte-temas-post.mjs`), gerada para web e Android; nunca editar `dist`.
- **O que muda**: só o cartão do post (moldura, motivo de fundo, selo com o nome do tema em texto). O app segue a paleta da data festiva; dentro do cartão vence o tema do post, e o motivo festivo de 48 px não aparece em post temático. Cor só por token semântico (a cor de cada tema vem do catálogo e é testada em contraste).
- **Animação**: em loop só enquanto o post está visível, no máximo 2 animando ao mesmo tempo; parada, com o quadro final, em "Remover animações" ou animações do sistema desligadas. Sem preferência nova e sem interruptor de admin na v1.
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
- **68a pronta, aguardando aprovação do visual (28/12/2026)**: catálogo (`temas-post.json`), artes (`scripts/arte-temas-post.mjs`), prévia (`npm run previa-temas-post` em `packages/design-tokens`, gera `dist/previa-temas-post.html`) e testes (`scripts/temas-post.test.mjs`: 10 ids, contraste do selo >= 4.5, moldura >= 3, texto sobre o fundo tingido >= 4.5, artes só com animações permitidas e sem script/URL). Nada de banco, web ou Android ainda.
- Motivo: canto superior do cartão, em cor cheia, animado; fundo do cartão tingido a 6% com a cor do tema, filete de 4 px e moldura na cor do tema. O motivo não fica atrás do texto nem da imagem.
- Próximo: depois da aprovação, 68b (banco). Geração de TS, Kotlin e CSS a partir do catálogo entra em 68c e 68d, para não retrabalhar caso o dono peça mudança nas artes.
