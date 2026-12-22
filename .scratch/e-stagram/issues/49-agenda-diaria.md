# 49 — Agenda Diária (desenho aprovado em 22/12/2026)

Só desenho e especificação. **Nada implementado nem aplicado na produção.** A implementação segue os tickets 49a a 49f, cada um só quando o dono pedir. Fora da v1 até então (não entra em nenhum ticket antigo).

## O que é
A "Agenda Diária" é um comunicado que o Grupo Criar recebe todo dia pelo Núcleo (e-mail interno, PDF). O e-Stagram passa a mostrá-la aos membros, montada com os componentes do próprio app. Existem dois formatos: **Diária** (Hoje, Clipping, Saúde e Bem-estar, Quiz) e **Especial** (texto livre, tabela, fotos com legenda). O uso é interno da empresa; direito autoral do clipping não é impedimento (decisão do dono).

## Decisões do dono (rodadas Q1 a Q24)
- **Escopo**: tudo (Hoje, Clipping, Saúde e Bem-estar, Quiz) e a Especial como edição à parte, com selo.
- **Quiz respondível**: uma resposta por pessoa por quiz; correção só depois de responder; o gabarito vem do PDF ("Resposta: Opção B") e nunca vai ao cliente antes da resposta. Contador no perfil: dois números (respondidas, acertos), sem ranking público. Sem curtida nem comentário nas edições.
- **Quem publica**: permissão avulsa "editor da Agenda" (concedida e revogada pelo admin) mais o admin. Não é o papel de moderador (fora da v1). Concessão, revogação, upload, publicação, substituição e exclusão ficam em `log_auditoria`.
- **Entrada**: menu para anexar o **PDF** do Núcleo. O servidor lê o texto por regras fixas (sem OCR, sem IA, sem chave de API) e cria um **rascunho**; o editor confere, corrige e só então publica. Se a leitura falhar, o mesmo formulário abre vazio (preenchimento manual). Nada vai ao ar sem a ação "Publicar".
- **Mesma data**: uma Diária por data; reenvio na mesma data é bloqueado e só passa com "Substituir" confirmado. A Especial pode ter várias no mesmo dia (cada uma é uma edição, identificada por título).
- **Onde aparece**: cartão "Agenda de hoje" no topo do feed; item "Agenda" na navegação; página `/agenda` com as edições dos últimos 30 dias; aviso no sino ao publicar; push só por preferência opcional ("Agenda diária"), desligado por padrão.
- **Guarda**: **30 dias**. Depois, apagar de verdade: edição, itens, imagens, PDF original, respostas do quiz e avisos. O placar (dois números) fica até a conta ser excluída. A regra entra no termo de privacidade, junto com o contador do quiz.
- **Links das notícias**: só `https` do domínio `nucleo.grupocriar.com.br`; qualquer outro vira item sem link. Abrem em nova aba com `noopener noreferrer` ("Ler no Núcleo"; exige o login do Núcleo).
- **PDF original**: só editor e admin (conferência), por link assinado de poucos minutos. Membros leem a edição montada.
- **Imagens**: a Diária usa cabeçalho próprio do e-Stagram (título, data, tipo), sem fotos. Na Especial, o editor anexa as fotos separadas na conferência (até 8, com legenda); sem elas, a Especial sai só com texto e tabela. Extração automática de fotos do PDF fica fora (melhoria futura).
- **Destaque**: itens do clipping com fundo preto no PDF viram o marcador `destaque` (selo textual "Destaque", não só cor). Nome confirmado pelo dono.

## O que os PDFs reais mostraram (exemplos de 17, 18 e 21/12 e uma Especial; **o conteúdo real não entra no repositório**, só arquivos sintéticos de teste)
- Diária: 3 ou 4 páginas, de 29 a 34 notícias, texto selecionável (InDesign), 215 links para o Núcleo, seções "HOJE", "CLIPPING DO DIA", "SAÚDE E BEM-ESTAR", "QUIZ DIÁRIO" e, na última página, "Resposta: Opção X". O tamanho da fonte muda entre edições (10/11/12 em uma, 11/13/14 em outra): a leitura usa **negrito = título** e **itálico = resumo**, nunca o tamanho.
- A ordem do texto no arquivo não é a de leitura (duas colunas): ler por posição (x, y) e por coluna. Palavras partidas no fim da linha ("cres-ce") precisam de reparo; casos ambíguos ("mato-grossense") vão para conferência.
- A fonte do item vem depois do último " – " ou " - " ("Portal G1", "Instagram DETRAN-GO", "YouTube Jovem Pan News Fortaleza").
- Especial: 5 páginas, sem links, títulos numerados em negrito, tabela de duas colunas com marcadores dentro das células, fotos com legenda. O título ("PL 8085/2014") está só na imagem do banner, então o editor digita o título. Divergências da própria fonte (banner 2014, texto 2026) são corrigidas na conferência.
- Datas: vêm do texto "21/12/2026 - segunda-feira" e do nome do arquivo ("21_de_dezembro_de_2026.pdf"); divergência vira alerta na conferência.

## Modelo (tabelas fechadas: RLS ligada; leitura de membros só por funções `security definer` com `search_path = ''`, `execute` revogado de `public`/`anon`)
- `agenda_editor(perfil_id, concedido_por, concedido_em)`.
- `agenda_edicao(id, tipo 'diaria'|'especial', data, titulo, estado 'rascunho'|'publicada', criada_por, publicada_por, publicada_em, arquivo_path, expira_em)`; índice único de Diária publicada por data.
- `agenda_item(id, edicao_id, secao 'clipping'|'saude'|'outros', ordem, titulo, fonte, resumo, link, destaque)`; tetos de tamanho e de quantidade no banco.
- `agenda_bloco(id, edicao_id, ordem, tipo 'paragrafo'|'titulo'|'lista'|'tabela'|'imagem', conteudo jsonb)` para "Hoje" e para a Especial; o banco valida a forma do `conteudo` (tabela com 2 a 4 colunas, texto simples, sem HTML).
- `agenda_quiz(edicao_id, pergunta, alternativas, explicacao)`, `agenda_quiz_gabarito(edicao_id, correta)` (sem política: só a função lê), `agenda_quiz_resposta(edicao_id, perfil_id, escolhida, correta, respondida_em)` com chave primária `(edicao_id, perfil_id)`, `agenda_placar(perfil_id, respondidas, acertos)`.
- Storage: balde privado `agenda` (`originais/<edicao>.pdf`, `imagens/<edicao>/<uuid>.webp`); nomes gerados pelo servidor.
- Funções: `agenda_criar_rascunho`, `agenda_salvar_rascunho`, `agenda_publicar(id, substituir)`, `agenda_excluir`, `agenda_listar`, `agenda_obter`, `agenda_responder_quiz(edicao, escolha)` (única, atômica, atualiza o placar e devolve a correta e a explicação), `agenda_conceder_editor`, `agenda_revogar_editor`, `agenda_limpar()` (pg_cron diário: apaga linhas e arquivos vencidos).
- Notificações: tipo `agenda` e chave de preferência própria no push (sem conteúdo no push além do título da edição).
- Exclusão e anonimização de conta: apaga respostas e placar; edições criadas pela pessoa ficam com autor "conta removida".

## Leitura do PDF (49b)
- Biblioteca de leitura de PDF só em JavaScript (sem binário nativo), versão fixa no lockfile, avaliada com `npm audit`; roda no servidor com limite de tempo (10 s) e de memória.
- Regras: separar colunas por posição; títulos de seção pelas fontes de cabeçalho; clipping por negrito (título) e itálico (resumo); fonte pelo último travessão; `destaque` por retângulo escuro atrás do item; links pelas anotações do PDF mapeadas ao item; quiz pela pergunta e alternativas `A) ...`; gabarito por `Resposta: Opção X`; seção desconhecida vira "outros", nunca erro.
- Especial: parágrafos, títulos (negrito maior), listas, tabela por linhas e retângulos; imagens não são extraídas.
- Saída: um objeto no formato do rascunho, validado por esquema fixo antes de gravar. A leitura nunca decide permissão nem publica.

## Segurança (checklist CLAUDE.md)
1. **Acesso**: RLS e testes como anônimo, membro, membro suspenso, editor, admin; IDOR por id de edição, rascunho invisível a membros, gabarito inacessível por qualquer consulta, resposta duplicada e corrida (duas abas), escalada (membro chamando funções de editor).
2. **Sessão**: nada novo; permissão de editor conferida dentro de cada função.
3. **Entrada/saída**: PDF com assinatura `%PDF-`, até 10 MB, até 12 páginas, sem criptografia e sem `/JavaScript`, `/JS`, `/Launch`, `/OpenAction`, `/AA`, `/EmbeddedFile`; todo texto do PDF é dado (nunca instrução nem HTML); renderização só por componentes React; links por lista de domínios; formulários validados no servidor (tamanhos, quantidade de itens, 2 a 4 colunas na tabela, 2 a 6 alternativas no quiz).
4. **Mídia**: fotos da Especial reencodadas no servidor (WebP, até 1600 px, sem EXIF), até 8 por edição e 5 MB cada; PDF original e imagens em balde privado, com link assinado curto.
5. **Abuso**: até 10 uploads por hora por editor; teto de edições por dia; respostas do quiz limitadas por pessoa; consultas paginadas e indexadas.
6. **Segredos/config**: nenhum segredo novo (sem IA externa); mensagens de erro sem detalhe interno; CSP e demais cabeçalhos inalterados.
7. **Dependências**: leitor de PDF e codificador de imagem vistos com `npm audit`; sem pacote abandonado.
8. **LGPD**: coletar só o necessário (placar de dois números; respostas por 30 dias); termo de privacidade atualizado; exclusão e anonimização apagam respostas, placar e arquivos.
9. **Auditoria**: concessão/revogação de editor, upload, publicação, substituição, exclusão e leitura do PDF original em `log_auditoria`.

## Tickets
- **49a — Banco**: tabelas, RLS, funções (inclusive quiz seguro e limpeza de 30 dias), balde e políticas do Storage, testes SQL em transação revertida. **Só vai para a produção quando o dono pedir**; depois, advisors de segurança e desempenho.
- **49b — Leitura do Diária**: módulo de leitura de PDF e testes com PDFs sintéticos que imitam a estrutura (sem conteúdo real). Validado localmente contra as três Diárias de exemplo.
- **49c — Menu do editor**: `/agenda/editar` (upload, rascunho, conferência com alertas, "Publicar"/"Substituir"), tela do admin para conceder e revogar editor, auditoria.
- **49d — Leitura na web**: cartão no feed, item de navegação, `/agenda` (30 dias), `/agenda/[id]`, quiz, placar no perfil, aviso no sino e preferência de push. E2E com servidores falsos (nada escreve na produção).
- **49e — Especial**: leitura de parágrafos, títulos, listas e tabela; fotos anexadas pelo editor; editor de blocos limitado; validado contra o exemplo de 5 páginas.
- **49f — Android**: leitura e quiz (só depois da web aprovada).

## Termo de privacidade (texto genérico, decisão do dono: "algo genérico nesse momento")
Entra no aviso de privacidade em 49d, com este texto-base (revisável depois):
> **Agenda Diária.** O e-Stagram mostra a Agenda Diária da empresa. Se você responder ao quiz diário, guardamos sua resposta por até 30 dias e mantemos apenas dois números no seu perfil (quantas perguntas você respondeu e quantas acertou), até a exclusão da conta. As edições e seus arquivos são apagados automaticamente após 30 dias. O arquivo original que o editor envia fica restrito a editores e administradores.

## Decisões finais (22/12/2026)
- Marcador "Destaque" confirmado.
- Termo genérico, texto acima.
- **Ordem: primeiro a web (49a a 49e), validada pelo dono; só depois o Android (49f).**


## Estado da implementação (22/12/2026)
- **49a (banco)**: migrations `20261222110000_agenda_enum` e `20261222110100_agenda` + `supabase/tests/agenda.test.sql` (RLS, funções, substituição, expiração, anonimização).
- **49d (web, leitura e editor)**: `/agenda`, `/agenda/[id]` (Diária com seções e quiz, Especial em leitura linear, histórico de 30 dias, placar pessoal), cartão no feed, aviso no sino, placar no próprio perfil, `/agenda/editor` (entrada manual, conferência, prévia, publicação, substituição, nova versão, exclusão), `/admin/agenda` (concede/revoga editor), texto de privacidade. Visual conforme `e-Stagram_Agenda_Especificacao_UI-UX.md` e o protótipo.
- **Fora desta entrega** (ordem do dono: web primeiro, depois Android): 49c (arquivo original do editor), 49e (fotos da Especial), 49f (Android), "Push da Agenda" (precisa de entrega push própria), troca da barra inferior do celular (proposta do protótipo, aguarda confirmação; a Agenda está na barra lateral e em "Mais opções").

## 49b — leitura automática do PDF (implementado em 22/12/2026, ainda não aplicado na produção)
- **Código**: `apps/web/src/features/agenda/pdf/` (`validar.ts`, `extrair.ts`, `linhas.ts`, `diaria.ts`, `especial.ts`, `ler.ts`, `modelo.ts`, `resultado.ts`; `sintetico.ts` só para teste), Server Action `lerPdfEdicao` em `acoes.ts`, upload em `NovaEdicao.tsx` (resultado com alertas antes de abrir a conferência). Biblioteca: `unpdf` 3.1.0 (versão fixa; pdf.js sem rede, sem worker nativo, `npm audit` limpo).
- **Banco**: migration `20261222130000_agenda_leitura_pdf.sql` (função `agenda_reservar_leitura_pdf`: só editor/admin, 10 leituras por hora por pessoa, auditoria `agenda_pdf_lido` só com o tamanho) + `supabase/tests/agenda_leitura_pdf.test.sql`. **A web nova depende dela**: sem a migration a leitura do PDF falha fechada ("indisponível") e a criação manual continua igual. Vai à produção só quando o dono pedir (manutenção ligada).
- **Fluxo**: o editor escolhe tipo, data e (Especial) título, anexa o PDF → o servidor confere permissão e limite no banco, valida o arquivo, lê, cria o rascunho pelas funções de 49a e devolve um resumo com alertas. Falha de leitura não cria rascunho (mensagem curta); falha só ao gravar cria rascunho vazio e avisa. O PDF não é guardado (49c continua pendente).
- **Limite de 4 MB** (não 10 MB): é o teto prático do corpo de uma Server Action na Vercel (~4,5 MB). As amostras reais têm 0,8 a 2,2 MB. Se um dia passar disso, o caminho é 49c (envio direto ao Storage).
- **Diária**: colunas pela posição (divisor no meio da página); seção pela fonte de título (Futura); notícia = título em negrito + resumo em itálico (nunca pelo tamanho); fonte = depois do último " – "/" - " do título; hífen de quebra consertado (ambíguos como "mato-grossense", prefixos e "ex-" mantêm o hífen e vão para o alerta); `destaque` por retângulo escuro atrás do título; link pela anotação que cobre as linhas da notícia, aceito só se for do Núcleo; Hoje em parágrafos (linha recuada ou salto vertical), legendas de imagem viram alerta (o número em destaque é imagem e não é lido); quiz com `A) …` e gabarito em `Resposta: Opção X.`; seção desconhecida vira "Outros assuntos" com alerta; data do PDF e do nome do arquivo conferidas contra a data escolhida (divergência = alerta).
- **Especial**: parágrafos (salto vertical), títulos em negrito (numerado "1." = nível 3, demais = nível 2), listas só se o PDF tiver glifo de marcador, tabela pela grade de linhas desenhadas (cabeçalho em negrito vira colunas; cabeçalho repetido na página seguinte é fundido; células com "•" nos itens recuados), legendas pequenas em itálico ignoradas, imagens não lidas; título digitado pelo editor.
- **Validado contra as amostras reais** (fora do repositório): Diárias de 17, 18 e 21/12 → 33, 34 e 29 notícias, todas com link do Núcleo, 3/0/2 destaques, quiz e gabarito corretos; Especial de 5 páginas → 40 blocos (28 parágrafos, 11 títulos, 1 tabela de 5 linhas). Funciona dentro do Next em produção (build + `next start`).
- **Testes**: `src/features/agenda/pdf/pdf.test.ts` com PDFs sintéticos gerados no próprio teste (texto inventado). Cobrem hífen, datas, validação (assinatura, tamanho, criptografia, JavaScript, OpenAction, escape hexadecimal, falso positivo em corpo de stream, varredura linear), PDF com ação escondida, 13 páginas, arquivo quebrado, PDF sem texto, tipo trocado, seções, destaque, links, quiz, alertas, texto hostil como texto puro e a Especial.
- **Fora desta etapa**: indicadores numéricos de Hoje (são imagem), fotos da Especial (49e), arquivo original (49c), Android (49f).
