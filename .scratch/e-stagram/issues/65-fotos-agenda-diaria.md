# 65. Fotos da Agenda Diária e novo layout da leitura (28/12/2026)

Pedido do dono (28/12/2026), a partir do kit "Agenda_Fotos_Integracao" (documento, prévia HTML e ZIP de código): mostrar as fotos do PDF da Diária na seção Hoje e atualizar o layout da Agenda. Só web; Android não muda (ainda não tem tela de Agenda, 49f).

## Regras (do kit, aceitas sem mudança)
- Escopo: só a **Diária**, seção Hoje. A Especial segue como estava. Entrada só por importação do PDF (sem upload avulso).
- Até 8 candidatas, em ordem de página, coluna e posição; fora da primeira página só entram imagens grandes o bastante; na primeira página só abaixo de 28% da altura (cabeçalho e marca ficam de fora). Máscaras, imagens pequenas, rotacionadas ou fora da página são ignoradas. Não é classificador semântico: o editor **sempre confere**.
- **Nada vem pré-selecionado.** O editor marca as que valem, escreve a **legenda (até 240 caracteres, serve de texto alternativo)** e reordena. Foto selecionada sem legenda bloqueia a prévia e o banco recusa a publicação. Rascunho aceita pendências.
- Na publicação, as não selecionadas são **apagadas**. Substituir troca o conjunto de fotos junto com itens e blocos (id publicado se mantém); substituir sem fotos remove as anteriores. Excluir e a limpeza de 30 dias levam as fotos em cascata.
- Edições antigas não ganham fotos retroativamente. O PDF original continua não sendo guardado (49c segue pendente).
- Legendas em itálico do PDF deixam de ser lidas como indicadores (só viram indicador se o texto tiver palavra de indicador); as demais viram alerta "Legendas para conferir".

## Persistência
- `private.agenda_foto` (RLS ligada, sem privilégio direto), imagem em `bytea` (WebP, até 256 KiB, só contêiner RIFF/WEBP conferido no banco), ligada à edição com `on delete cascade`. Escolha do kit: sem bucket novo, para trocar e apagar na mesma transação. Custo: até 2 MiB por edição (8 x 256 KiB), no máximo 30 edições vivas, cerca de 60 MiB no pior caso.
- RPCs `agenda_importar_fotos` (só editor, só rascunho de Diária do próprio editor, uma carga por rascunho, 20 por minuto; ou cópia de outra edição ao duplicar) e `agenda_ler_foto` (membro ativo; edição dentro do prazo; publicada só a incluída; rascunho só editor). `agenda_montar`, `agenda_salvar_rascunho` e `agenda_publicar` ganharam só trechos aditivos (conferido por diff contra as versões em produção).
- Rota `GET /agenda-fotos/<edicao>/<foto>` (dois UUIDs; sessão do usuário, sem chave administrativa; `Cache-Control: private, no-store`, `nosniff`, `Cross-Origin-Resource-Policy: same-origin`). O navegador pede cada imagem por ela; a montagem da edição devolve só metadados.
- Conversão no servidor com `sharp` (RGB/RGBA, até 4 milhões de pixels de origem, 1600/960/640 px, até 256 KiB por WebP, 2 MiB por edição).

## Layout (web)
Galeria (`Galeria.tsx`) na seção Hoje e na conferência (selecionar, legenda, subir/descer), diálogo nativo com setas e Esc; cabeçalho com linhas vetoriais; barra de seções rolável que revela a aba ativa e respeita `data-quieto`; histórico com altura limitada; quiz com texto de resposta quebrando linha; painel "Pendência" separando Bloqueio e Aviso; prévia fictícia `/agenda-previa` atualizada (só dev).

## Entrega
Migration `20261228110000_agenda_fotos_diaria.sql`; teste `supabase/tests/agenda_fotos.test.sql` (anônimo, membro, suspenso, editor, outro editor, admin; importar, salvar, publicar, copiar, substituir com e sem fotos, vencida, excluir, limpeza); testes web `fotos.test.ts` e `pdf/fotos-integracao.test.ts` (este último só roda com `AGENDA_PDF_TESTE` apontando para o PDF de 23/12, fora do repositório; o arquivo não está na pasta de PDFs de exemplo, então não foi executado com ele).
