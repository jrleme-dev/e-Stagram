# Android: o que testar em aparelho

Lista viva. O ambiente de desenvolvimento não tem emulador, então tudo abaixo precisa ser conferido num celular com o app de **release** (produção). Marque `[x]` e anote o que falhar (tela, o que fez, mensagem exata).

Como gerar o app (PowerShell, em `apps\android`, depois de `git pull` e `npm run build -w packages/design-tokens`):

```
.\gradlew.bat :app:assembleRelease "-Pestagram.supabaseUrl=https://nmgeoffslepvnayrqypt.supabase.co" "-Pestagram.supabaseChavePublicavel=<chave publicável>" "-Pestagram.versionCode=1" "-Pestagram.versionName=0.1.0"
```

## Ticket 17: curtir, comentar, menu do post — validado pelo dono (16/12/2026)

## Ticket 18: publicar
- [ ] Post só de texto aparece no feed (aba Geral) e no meu perfil.
- [ ] Post com 1 imagem e com 4 imagens; tentar a quinta mostra aviso.
- [ ] Foto tirada na hora (sai girada no arquivo) aparece na orientação certa.
- [ ] Remover uma imagem antes de publicar.
- [ ] Texto alternativo: aparece na leitura do post pela web (ou é lido pelo TalkBack).
- [ ] Digitar `@` + começo de um nome mostra sugestões; tocar completa o nome. Precisa de outro usuário ativo.
- [ ] Contador passa de 280: botão Publicar desabilita.
- [ ] Sem internet ao publicar: mensagem de conexão, o texto digitado permanece.
- [ ] Publicar 31 posts em uma hora mostra a mensagem de limite (opcional).

## Ticket 19: pessoas e perfil
- [ ] Aba Pessoas lista os membros em ordem alfabética; digitar filtra por nome e por @usuario.
- [ ] Seguir/Seguindo muda na hora; fechar e abrir o app mantém o estado. Conferir na web.
- [ ] Tocar numa pessoa abre o perfil: nome, @usuario, bio, cargo/setor, seguidores/seguindo e posts dela.
- [ ] Seguir pelo perfil atualiza o número de seguidores.
- [ ] Tocar em "seguidores" e "seguindo" abre as listas; tocar numa pessoa da lista abre o perfil dela; Voltar volta para o perfil.
- [ ] Tocar no @usuario de um post (feed) abre o perfil do autor.
- [ ] No perfil: curtir, abrir post, comentar, editar/excluir o próprio post e denunciar funcionam como no feed.
- [ ] Aba Perfil mostra o meu perfil, sem botão Seguir, com Ajuda e Desconectar embaixo.
- [ ] Botão Voltar do sistema: post → perfil → abas, sem fechar o app antes da hora.
- [ ] Conta suspensa ou removida: o perfil aparece como "não está disponível" (precisa de um segundo usuário para suspender).

## Ticket 20: notificações
- [ ] Com outra conta: seguir você, curtir, comentar e marcar você num post. Cada uma gera um aviso na aba Notificações (pode levar até 1 minuto para o selo aparecer na barra).
- [ ] O selo (bolinha) no ícone de Notificações aparece com avisos não lidos e some depois de "Marcar tudo como lido".
- [ ] Avisos não lidos aparecem em negrito com bolinha; depois de marcar, ficam normais.
- [ ] Várias curtidas no mesmo post viram um aviso só ("Ana e mais 2 pessoas curtiram seu post").
- [ ] Tocar em "começou a seguir você" abre o perfil da pessoa; tocar em curtida/comentário/menção abre o post (mesmo um post antigo que não está no feed).
- [ ] No post aberto por aqui, Voltar volta para a lista de notificações.
- [ ] Post apagado depois do aviso: tocar mostra "Este post não está mais disponível".
- [ ] Avisos de Instant e reação a Instant aparecem como texto (abrir fica para o ticket de Instants).
- [ ] TalkBack lê "Nova. ..." nos não lidos e "Notificações, N não lidas" na barra.

## Ticket 21: Instants
Precisa de duas contas que se sigam mutuamente (A segue B e B segue A). Um aparelho com o app de cada uma, ou o app numa conta e a web na outra.
- [ ] O ícone de câmera no topo abre a tela Instants. Sem seguidores mútuos, enviar mostra "Você ainda não tem seguidores mútuos...".
- [ ] "Tirar uma foto" abre a câmera do celular; a foto aparece na prévia; legenda de até 100 caracteres; "Descartar" apaga a foto.
- [ ] "Enviar..." mostra "Instant enviado para N pessoas" com a ação **Desfazer** (vale ~10 s). Desfazer remove o Instant do outro lado.
- [ ] Na outra conta: bolinha no ícone da câmera (até 1 minuto) e aviso em Notificações; tocar no aviso abre a tela Instants.
- [ ] "Ver" abre o Instant em tela cheia com a legenda. **Fechar e tentar abrir de novo: não aparece mais** (visualização única).
- [ ] Com o Instant aberto, tirar print de tela ou ver os apps recentes: a imagem não aparece (tela preta/bloqueada). Fora do Instant, print funciona normal.
- [ ] Reagir com um emoji (só uma vez); a pessoa que enviou recebe o aviso e vê "N reações" em "Enviados por você".
- [ ] "Enviados por você" mostra quantos viram.
- [ ] Denunciar um Instant (motivo + detalhe) e Silenciar o remetente (depois disso os próximos dele não chegam).
- [ ] Instant com mais de 24 h ou já aberto em outro aparelho some da lista e mostra "não está mais disponível".
- [ ] Botão Voltar do sistema durante a visualização fecha o Instant (e ele não volta).
- [ ] Limite: o 21º Instant em 24 h mostra a mensagem de limite (opcional).
- [ ] Conferir que não sobrou foto: Configurações do Android > Apps > e-Stagram > Armazenamento: o cache não cresce com fotos de Instants depois do envio.

## Ticket 22: foto ampliada, câmera/galeria, carregamento
- [ ] No feed e na tela do post, tocar numa foto abre em tela cheia (tocar no resto do cartão continua abrindo o post).
- [ ] Post com várias fotos: deslizar troca de foto ("2 de 4"); pinça e toque duplo ampliam; ampliada, arrastar move a foto; botão X e botão Voltar fecham.
- [ ] Publicar: botões "Câmera" e "Galeria". Câmera tira a foto e ela entra na lista; Galeria permite escolher até 4; cancelar a câmera não deixa nada.
- [ ] Publicar e Enviar comentário mostram o indicador girando e o texto "Publicando…/Enviando" enquanto rodam; o botão fica travado.

## Ticket 23: responder comentário
As migrations `20261216150000` e `20261216150100` foram aplicadas na **produção** em 16/12/2026, a seu pedido (o teste SQL ainda não foi rodado em nenhum banco; o dev está inacessível). Use o app de release.
- [ ] Em cada comentário há "Responder"; ao tocar, aparece "Respondendo a @usuario" acima da caixa, com "Cancelar".
- [ ] Enviar a resposta: ela aparece recuada embaixo do comentário, com "Ocultar respostas" / "Ver N respostas".
- [ ] Responder a uma resposta: entra na mesma lista, sob o comentário de origem.
- [ ] A pessoa respondida recebe a notificação "respondeu ao seu comentário"; tocar abre o post.
- [ ] Excluir uma resposta (a sua) e excluir um comentário com respostas (as respostas somem junto; o número de comentários do post diminui).
- [ ] Denunciar uma resposta de outra pessoa.

## Ticket 25: Configurações
Abra pelo avatar no topo > "Configurações" ou pela aba Perfil > "Configurações".
- [ ] Os campos vêm preenchidos com o seu perfil. Salvar muda nome, bio, cargo e setor; o nome no topo e no perfil atualiza na hora.
- [ ] Trocar o @usuário funciona uma vez; tentar de novo em seguida mostra "só uma vez a cada 30 dias"; usuário já em uso mostra "não está disponível".
- [ ] Nome vazio, bio com mais de 160 caracteres e usuário inválido mostram mensagem sem enviar.
- [ ] "Trocar foto": escolher da galeria; a foto aparece na tela (a antiga é apagada do servidor). "Remover foto" volta às iniciais.
- [ ] Obs.: a foto aparece só nas Configurações por enquanto; feed, perfil e comentários seguem com iniciais (ficam para um ticket próprio, pois o feed ainda não entrega a foto).
- [ ] "Instants silenciados" lista quem você silenciou e "Deixar de silenciar" tira da lista.
- [ ] Sem internet, a tela mostra erro com "Tentar de novo".

## Ticket 26: duplo toque para curtir
- [ ] Feed e tela do post: dois toques seguidos na imagem curtem o post e mostram um coração grande no meio; se já estava curtido, continua curtido (não descurte).
- [ ] Um toque só na imagem continua ampliando (agora com uma pequena espera para saber se vem o segundo toque).
- [ ] Na web, o mesmo: dois cliques na imagem curtem; um clique amplia.

## Ticket 27: reações (migration aplicada em produção; deploy do web na Vercel necessário)
- [ ] Toque no coração do post: reage com ❤️; toque de novo tira. Toque longo abre as 6 reações; escolher outra troca; escolher a mesma tira.
- [ ] O número total não muda ao trocar de reação; ao lado aparecem até 3 reações mais usadas com a quantidade.
- [ ] Duplo toque na imagem só reage com ❤️ se você ainda não reagiu (não troca nem tira).
- [ ] Nos comentários e respostas: mesmo botão (toque e toque longo).
- [ ] Sem internet ou com erro: a reação volta ao que era e aparece um aviso.
- [ ] Na web: botão ❤️ e a seta ▾ ao lado abrindo o seletor (Esc fecha).

## Ticket 28: figurinhas em comentários (migration aplicada em produção; deploy do web na Vercel necessário)
- [ ] Na tela do post, "Figurinha" abre a biblioteca (Todas / Minhas). Escolher uma coloca a prévia na caixa; dá para enviar só a figurinha, sem texto, ou com texto.
- [ ] "Criar figurinha": escolher uma imagem (de preferência PNG com fundo transparente). Ela vira figurinha e já é selecionada. Criar a mesma imagem de novo reaproveita a existente (aparece só uma vez em "Todas").
- [ ] Responder a um comentário também aceita figurinha.
- [ ] Figurinha animada criada pelo site anima no Android 9 ou mais novo; com "remover animações" ligado no sistema fica parada.
- [ ] Limites: depois de 20 usos na hora ou 30 criadas, aparece a mensagem de limite.
- [ ] Figurinha removida pela administração aparece como "Figurinha removida" no comentário.
- [ ] Na web: botão "Figurinha" ao lado de "Comentar"; criar a partir de PNG, JPEG, WebP ou GIF (inclusive animado).

## Ticket 29 — som nas figurinhas (testar após aplicar a migration na produção)
- [ ] Criar figurinha: escolher imagem, tocar "Gravar som", aceitar a permissão do microfone; grava 3 s.
- [ ] "Ouvir" toca a gravação; "Regravar" e "Remover som" funcionam; negar a permissão mostra o aviso.
- [ ] "Criar e usar" insere a figurinha no comentário com o selo 🔊.
- [ ] O som só toca ao tocar na figurinha (nunca sozinho) e um som interrompe o anterior.
- [ ] Web: em `/post/:id` o navegador pede o microfone; som toca só ao clique.

## Modo manutenção
- [ ] Com `MANUTENCAO=1` publicada na Vercel, abrir o app: aparece a tela animada (engrenagens e pontos).
- [ ] Remover a variável e redeployar: em até 30 s o app volta ao normal sem reabrir.

## Tickets 30 a 32 (figurinha, emoji, menção em comentário)
- [ ] Criar figurinha (imagem + som opcional) e usar num comentário: sobe sem erro (depende da migration 30).
- [ ] Botão 😊 no comentário e na publicação insere o emoji (no app, no fim do texto).
- [ ] Digitar `@` no comentário mostra sugestões; escolher troca o trecho (depende da migration 32 para o aviso).
- [ ] Quem foi marcado recebe aviso "marcou você em um comentário" e o @ vira link no web.

## Ticket 50d: Eventos no Android (0.6.0, código 17; sem migration nova)
- [ ] Menu da conta (avatar) tem "Eventos". Abre a lista com as abas Próximos e Passados, agrupada por mês; vazio mostra uma frase.
- [ ] No feed Geral, o evento aparece como cartão **sem autor** (sem nome, @ nem menu de três pontos), com capa, dia/mês, situação, quando, local, trecho, "Ver evento" e "Lembrar-me". Curtir/reagir e o botão de comentários funcionam.
- [ ] Tocar no cartão ou em "Ver evento" abre o detalhe. "Ver reações e comentários" abre o post (comentários) e, ao voltar, volta ao evento.
- [ ] "Lembrar-me": duas opções (véspera 17h, no dia / 1 hora antes). Opção cujo horário já passou fica desligada com aviso. Salvar muda o botão para "Lembrete ativo" no feed e no detalhe; "Sem lembrete" desliga.
- [ ] "Adicionar ao calendário" abre o app de calendário do aparelho já preenchido (dia inteiro e com horário).
- [ ] "Abrir o link do evento" só aparece com link https e abre no navegador.
- [ ] Organizador (e administrador com a permissão): "Novo evento" na lista; formulário com título, descrição, dia inteiro, datas dd/mm/aaaa e horas hh:mm (máscara), local, link, capa (escolher, trocar, remover). Erros aparecem no campo certo; limite de 10 eventos por dia vira mensagem.
- [ ] Editar evento carrega os valores; trocar a capa funciona; quem tinha lembrete recebe aviso de mudança.
- [ ] Cancelar evento (motivo opcional) mostra "Cancelado". Administrador: "Remover o evento" pede motivo.
- [ ] Administração > Organizadores: conceder pelo @usuário e revogar.
- [ ] Lembrete chega como aviso no sino ("Amanhã às 10:00: …") e como push; tocar abre o detalhe do evento.
- [ ] Membro sem permissão não vê "Novo evento".

## Ticket 52: aviso da Agenda no feed e Organizadores com Agenda (0.6.1, código 18; exige a migration 20261223100000 na produção)
- [ ] Ao publicar uma Agenda (Diária ou Especial) na web, o feed Geral do app mostra um cartão **sem autor e sem menu**, com a moldura animada, título "Nova Agenda Diária/Especial", a frase com o dia e o botão "Abrir a Agenda".
- [ ] "Abrir a Agenda" abre o navegador na edição certa (`/agenda/<id>`). Curtir e comentar o aviso funcionam.
- [ ] No dia seguinte o aviso sai do feed Geral (a edição continua na web).
- [ ] Administração > Organizadores: conceder pelo @usuário com "Criar eventos", "Agenda diária" ou as duas; a lista mostra uma pessoa por linha com cada permissão e "Revogar" separado; o membro com a permissão passa a ver o que lhe cabe (Novo evento / editar Agenda na web).
- [ ] Sem nenhuma permissão marcada o botão "Conceder" fica desligado.


## Ticket 51d: temas de datas festivas (0.6.1, código 18, junto com o ticket 52; as exceções do admin exigem a migration 20261223110000 na produção; sem ela o app usa só o calendário do código)
- [ ] Num dia festivo (ou com a data do aparelho alterada: Natal 20–25/12, Ano Novo 28/12–01/01, Páscoa, Dia das Mães, Dia dos Pais, Dia das Crianças, Dia do Trabalhador, Festa Junina): fundo, links, anel de foco, aba/selo em destaque e o logotipo mudam de cor, em claro e em escuro; botão primário, erro e sucesso continuam iguais.
- [ ] Ornamento vetorial ao lado do "e-Stagram" (topo da tela principal e telas de acesso); nenhum no dia comum.
- [ ] Feed (Seguindo e Geral): faixa escura com "GRUPO CRIAR", saudação, frase de apoio e ilustração que flutua e brilha por poucos segundos (2 ciclos). Trabalhador e Junina: só ornamento, sem faixa.
- [ ] "✕" dispensa a faixa; aparece "Mostrar saudação de …", que a traz de volta. A dispensa vale por conta, data e ano; outra conta no mesmo aparelho ainda vê a faixa.
- [ ] Com "Remover animações" do sistema ligado, a faixa aparece parada (quadro final).
- [ ] Configurações > Aparência > "Temas de datas festivas": desligar tira cores, ornamento e faixa na hora; ligar traz de volta. Vale só neste aparelho.
- [ ] Virada do dia (meia-noite de Brasília) ou voltar ao app no dia seguinte atualiza o tema sem reabrir.
- [ ] Administração > Temas: lista das 8 datas padrão com "Ver agora" (prévia local, some ao sair da aba), "Desligar/Religar" neste ano; criar data extra (nome, saudação opcional, paleta, início e fim AAAA-MM-DD, até 14 dias, início não no passado); remover extra. Erros em português.
- [ ] Data extra criada na web chega ao app ao abri-lo (ou em até 6 h) e vence a data padrão; data padrão desligada pelo admin some no app (a tela de login continua com o calendário do código).
- [ ] Sem rede, o app usa o último valor guardado; sem nunca ter baixado, usa o calendário do código.

## Ticket 51e e 53 (efeitos dos temas e boletim; ainda não instalado em aparelho)
- [ ] Num dia festivo (ou data do aparelho alterada): botão central "Publicar" da barra inferior com o enfeite da data no canto, só na Página inicial e sem mudar o tamanho do botão; botão "Entrar" do login com o enfeite (sem ele enquanto "Processando…").
- [ ] Barra inferior e topo com fundo elevado e filete de 2 dp; item ativo na cor de destaque; faixa de 10 dp no topo só em Natal, Dia das Crianças e Festa Junina.
- [ ] Cartões de post com borda no tom do tema e filete; cartões de Agenda e Evento com motivo no canto (nenhum em Trabalhador e Junina) sem cobrir o título.
- [ ] Campos do login, busca de Pessoas, Publicar e compositor do feed com borda no link, fundo de seleção e filete; erro continua vermelho.
- [ ] Configurações > Aparência: "Efeitos decorativos" (some o enfeite, filetes, motivos e faixa; cores continuam) desabilitado quando "Temas de datas festivas" está desligado; "Remover animações" para o brilho do logotipo.
- [ ] Brilho do ornamento do logotipo: 2 ciclos curtos ao abrir o app, uma vez; sem brilho com "Remover animações" ou com as animações do sistema desligadas. Saudação do feed parada.
- [ ] Boletim: depois do deploy, popup "Novidades" com "Olá, <primeiro nome>!" e os itens do seu papel (admin vê itens a mais); "Entendi", voltar ou tocar fora fecham e não volta mais; outra conta vê o seu.

## Ticket 54 (endereço do evento; ainda não instalado em aparelho)
- [ ] Novo evento: campo "Endereço (opcional)" abaixo de Local; vazio é aceito; menos de 5 caracteres ou mais de 200 mostra erro em português.
- [ ] Detalhe do evento com endereço: mostra o endereço sob o local e o botão "Abrir no mapa" (alvo de toque confortável) que abre o app de mapas com a busca; sem app de mapas, abre o navegador; se nada abrir, aparece aviso.
- [ ] Editar o evento: o endereço vem preenchido; apagar tudo remove o endereço e o botão some; trocar só o endereço não gera aviso para quem marcou lembrete.
- [ ] O endereço não aparece no cartão do feed nem no evento exportado para o calendário.
- [ ] Evento sem endereço (ou criado por app antigo): detalhe igual ao de antes, sem botão.
- [ ] Só depois de a migration estar aplicada na produção (o app novo envia `p_endereco`).

## Tickets 55 e 56 (eventos por qualquer membro e convite por link; ainda não instalado em aparelho)
- [ ] Qualquer membro vê o botão "Novo evento" em Eventos; ao criar o segundo no mesmo dia aparece "Você atingiu o limite de eventos criados nas últimas 24 horas..."; com 2 em andamento (em dias diferentes) aparece "Você já tem 2 eventos em andamento...".
- [ ] Administração > Organizadores: o rótulo é "Mais eventos (até 10 por dia)"; revogar mostra o texto do limite comum.
- [ ] Administração > Convites: botão "Novo link de convite" (sem e-mail), diálogo com cargo/setor/@usuário reservado; o link gerado abre o compartilhamento; a lista mostra "Link sem e-mail" e, depois do uso, o e-mail de quem se cadastrou.
- [ ] Só depois de as migrations 55 e 56 estarem aplicadas na produção.

## Tickets 57, 58 e 59 (temas na hora, login por @usuário, botão de tema; ainda não instalado em aparelho)
- [ ] Administração > Temas: "Desligar" tira o tema do app na hora; "Religar" ou criar data extra para hoje aplica o tema novo sem reabrir o app.
- [ ] Tela de entrada: campo "E-mail ou @usuário"; entrar com `@usuario` (com e sem @) e com e-mail; senha errada mostra "E-mail, usuário ou senha incorretos."
- [ ] Tela de entrada: o botão sol/lua no canto responde ao toque (claro/escuro).
- [ ] Só depois de a migration 58 estar aplicada na produção.

## Ticket 60 (editar comentário e resposta na hora; ainda não instalado em aparelho)
- [ ] Em um comentário meu recente aparece "Editar"; salvar mostra o texto novo e "· editado" ao lado do horário; depois de 30 minutos o botão some.
- [ ] Responder a um comentário que tem respostas ainda fechadas mostra todas as respostas (a nova junto), sem puxar para atualizar.
- [ ] Texto vazio ou com mais de 500 caracteres no diálogo de edição é recusado.
- [ ] Só depois de a migration 60 (`comentario_editar`) estar aplicada na produção.

## Ticket 61 (menções entre mútuos e @todos; ainda não instalado em aparelho)
- [ ] Ao escrever `@` em post ou comentário, as sugestões mostram só quem eu e a pessoa nos seguimos; sendo admin (com 2FA) aparecem todos e a linha "todos".
- [ ] Marcar alguém que não é mútuo não gera link nem aviso; admin marcando `@todos` avisa todos uma vez; a 4ª vez em 24 h mostra "Você já usou o @todos 3 vezes...".
- [ ] Só depois de a migration 61 (`mencoes_mutuos_todos`) estar aplicada na produção.

## Ticket 63 (Conversas animado; ainda não instalado em aparelho)
- [ ] Com mensagem não lida o ícone de Conversas no topo balança de tempos em tempos e mostra o número; sem não lidas fica parado e sem selo.
- [ ] Com "Remover animações" ligado (Preferências) ou animações do sistema desligadas, o ícone não balança.
- [ ] O selo de Notificações (barra inferior) não muda ao receber mensagem.

## Ticket 67 (Eventos: busca, calendário e lista compacta; ainda não instalado em aparelho)
- [ ] Em Eventos, o campo "Buscar evento ou local" filtra por título ou local sem diferenciar acento nem maiúscula; o "x" limpa a busca; aparece "N eventos encontrados" (TalkBack anuncia).
- [ ] O botão do calendário abre a folha "Filtrar por dia": só os dias com evento da aba são tocáveis; tocar filtra a lista, aparece o chip "dd/mm · Limpar filtro" e a folha fecha; tocar de novo no mesmo dia (ou no chip) limpa. Setas mudam só o mês do calendário.
- [ ] Na aba Próximos, o primeiro evento (ou o que está acontecendo) vira cartão de destaque, com a capa e o selo sobre ela quando houver; some na aba Passados.
- [ ] Busca sem resultado mostra "Nenhum evento encontrado" e "Limpar busca e filtro"; trocar de aba limpa busca e dia.
- [ ] O sino em cada linha abre "Lembrar-me deste evento"; salvar atualiza o ícone da linha sem recarregar; evento encerrado ou cancelado não mostra o sino de ação.
- [ ] Com letra grande e em tema escuro, nada se sobrepõe; alvos de toque com pelo menos 48 dp.

## Ticket 68 (posts com tema; ainda não instalado em aparelho)
- [ ] No compositor aparece "Tema (opcional)" com "Nenhum" marcado e 10 temas (ícone e nome em texto); com enquete ligada o seletor continua e o tema escolhido é mantido (68e).
- [ ] Publicar com tema mostra o cartão no feed com fundo levemente colorido, filete de 4 dp no topo, borda na cor do tema, selo (ícone + nome), grafismo no canto e motivo animado ao lado do menu de três pontos; o motivo não fica embaixo do botão "…".
- [ ] A animação começa quando o cartão aparece, dura dois ciclos e para; rolar para fora e voltar não repete. Com "Remover animações" ou animações do sistema desligadas, nada se move.
- [ ] Post só de texto com tema usa texto maior em negrito; foto do post aparece inteira (o tema nunca a substitui).
- [ ] Claro e escuro: texto e selo legíveis (cor do tema muda entre claro e escuro); letra grande não corta o selo.
- [ ] Editar (até 30 min) mostra o seletor com o tema atual; trocar ou tirar o tema funciona; só editar o texto não conta no teto.
- [ ] A 4ª aplicação de tema em 24 h mostra "Você já aplicou 3 temas nas últimas 24 horas..."; post de evento e aviso da Agenda nunca mostram tema.
- [ ] Enquete com tema (68e, exige a migration 20261230100000): o cartão mostra o tema, votar funciona e a edição permite trocar ou tirar o tema.
- [ ] Só depois de a migration 20261228150000 (`post_tema`) estar aplicada na produção (com manutenção ligada) e antes de distribuir o APK.

## Ticket 69 (aniversários; ainda não instalado em aparelho)
- [ ] No menu do topo (avatar) aparece "Aniversariantes do mês": abre o mês atual agrupado por dia (avatar, nome, @usuário); as setas "Mês anterior/seguinte" trocam o mês (o ano vira em dezembro/janeiro); mês sem ninguém mostra a explicação; "Voltar" e o botão voltar do sistema fecham.
- [ ] Novo layout (69d): no topo da tela do mês há "Veja quem comemora com você em {mês}." e o botão "Meu aniversário" (abre Preferências); quem faz aniversário hoje (no mês atual) aparece num resumo parado com a arte "Festa", rostos com anel, "Hoje é aniversário de X" ou "N aniversariantes hoje" e "Ver cartão" / "Ver cartões de hoje"; o resumo não marca o cartão como visto.
- [ ] Lista com ícone de data (dia + mês curto, "HOJE" em destaque; dia repetido não repete o ícone), nome em negrito e seta para o perfil; o botão de calendário abre "Escolher mês": só dias com aniversário são tocáveis (48 dp), tocar filtra a lista e "Limpar" volta; a caixa "Sua privacidade" leva a Preferências.
- [ ] Quem faz aniversário hoje aparece destacado, com "· hoje" no dia e o botão "Ver cartão" que abre o post do dia; tocar na linha abre o perfil.
- [ ] Só aparecem a própria pessoa e seguidores mútuos; quem não é mútuo, quem foi suspenso ou anonimizado não aparece.
- [ ] Em Preferências, "Data de aniversário (opcional)": escolher dia e mês e "Salvar data" mostra "Data salva: 15 de março."; trocar o mês para um com menos dias descarta o dia impossível e mostra "Escolha um dia válido para o mês selecionado."; a nota "Só dia e mês. Só você e seus seguidores mútuos veem a data." e "Até 3 alterações em 30 dias. Apagar não conta." aparecem; "Apagar data" pede confirmação ("Apagar data?") e remove; a 4ª mudança em 30 dias mostra "Você já mudou a data 3 vezes...".
- [ ] No popup do boletim que traz o item "Aniversários", aparece "Preencha sua data de aniversário" (só para quem ainda não informou); o botão vira "Agora não"; fechar de qualquer jeito não pergunta de novo; salvar a data mantém o popup aberto.
- [ ] No perfil próprio e no de um seguidor mútuo aparece "Aniversário: 15 de março" (sem ano); no perfil de quem não é mútuo não aparece nada.
- [ ] No dia do aniversário (00:05 de Brasília) o cartão aparece no feed Geral: avatar grande, "Hoje é aniversário de {nome}" e "Deixe seu parabéns nos comentários."; com 3 ou mais aniversariantes no mesmo dia é um cartão só, com os avatares e os nomes.
- [ ] A animação (balões e confete) toca duas vezes ao aparecer pela primeira vez e para; rolar para fora e voltar, ou abrir o app no outro aparelho (web), não repete; com "Remover animações" ou animações do sistema desligadas o cartão já nasce parado.
- [ ] No cartão não há menu de três pontos nem nome de autor; reações e comentários funcionam; o aniversariante vê "Ocultar meu cartão", que pede confirmação ("Ocultar meu cartão?") e some o cartão para todos; os nomes no cartão são texto, sem link.
- [ ] O cartão não aparece em Seguindo nem no perfil; abre no detalhe pelo aviso, e some do Geral à meia-noite.
- [ ] Notificação "Hoje é aniversário de {nome}" chega aos mútuos (respeitando silenciados) e abre o cartão.
- [ ] Letra grande e tema escuro: balões não cobrem o texto e os alvos de toque têm pelo menos 48 dp.
- [ ] Só depois de as migrations 20261228160000 (`aniversarios_enum`) e 20261228160100 (`aniversarios`) estarem aplicadas na produção (com manutenção ligada) e antes de distribuir o APK. Sem cadastro no app: a data do cadastro é só na web.

## Ticket 70b (próximos eventos no topo do feed; ainda não instalado em aparelho)
- [ ] Com evento em andamento ou nos próximos 14 dias, "Próximos eventos" aparece abaixo da saudação festiva e acima da caixa de publicar, em Geral e em Seguindo (inclusive para quem não segue ninguém).
- [ ] Um evento ocupa a largura toda; com vários, o próximo cartão aparece cortado na borda, a faixa desliza com o dedo e o feed continua rolando na vertical; no máximo 5 cartões, todos com a mesma altura.
- [ ] Selos: "Acontecendo agora", "Hoje", "Amanhã" e "Em N dias"; evento que começou antes de hoje fica no fim.
- [ ] Tocar no cartão abre o evento; "Ver todos" abre a lista; voltar retorna ao feed.
- [ ] "Lembrar-me" salva e o botão vira "Lembrete ativo" na faixa e no post do mesmo evento; o botão some quando os dois horários já passaram e não há lembrete.
- [ ] Sem eventos no período, ou em modo avião, a faixa some sem deixar espaço; ao voltar a internet, reaparece.
- [ ] App aberto de um dia para o outro: ao voltar para ele, os selos estão certos.
- [ ] Letra grande, tema escuro e tema festivo legíveis; TalkBack lê título, data completa, horário e local, e o botão diz de qual evento é.

## Ticket 71 (widget do feed na tela inicial; visto só em aparelho virtual sem internet, ainda não em aparelho de verdade)
- [ ] Na lista de widgets do aparelho aparece "e-Stagram: posts recentes" com posts fictícios (Android 12 ou mais novo) ou o ícone (anteriores).
- [ ] Preferências, "Widget na tela inicial", "Adicionar à tela inicial": o Android pergunta; ao aceitar, abre a configuração; cancelar deixa o widget com "Toque para configurar".
- [ ] Na configuração, Geral vem marcado; "Cancelar" ou voltar não cria o widget; sem estar logado, aparece "Entre no e-Stagram primeiro".
- [ ] O widget mostra até 10 posts, rola, e reduzido à altura mínima mostra só o mais recente; aumentar volta à lista. Dois widgets (Geral e Seguindo) mostram cada um o seu.
- [ ] "Ocultar conteúdo" deixa só "Fulano publicou" e o tempo; evento e Agenda não mostram o título. Mudar por Preferências (e segurando o widget, no Android 12 ou mais novo) funciona.
- [ ] Evento, Agenda e enquete aparecem em uma linha; cartão de aniversário nunca aparece.
- [ ] Tocar no post abre o post, inclusive com Mensagens ou Preferências abertas; post apagado mostra "Este post não está mais disponível."; o título abre o feed na aba do widget; "+" abre Publicar.
- [ ] "Atualizar" mostra "Atualizando…" e a hora nova; tocar várias vezes seguidas não repete dentro de um minuto.
- [ ] Publicar, editar ou excluir um post no app muda o widget em seguida.
- [ ] **Sair da conta**: o conteúdo some na hora, também em modo avião. Entrar de novo com a mesma conta traz os posts; com outra conta aparece "Toque para configurar".
- [ ] Suspender a conta de teste: na atualização seguinte aparece "Entre no e-Stagram para ver os posts", sem dizer o motivo.
- [ ] Modo avião por mais de 24 horas: o texto some e aparece "Abra o e-Stagram para atualizar".
- [ ] **Tela de bloqueio**: no Android 16 ou mais novo, o widget não é oferecido na tela de bloqueio (conferir também em Samsung).
- [ ] Reiniciar o aparelho: o widget volta e continua se atualizando de hora em hora; deixar uma noite e conferir o uso de bateria do app.
- [ ] Tema claro, escuro e sistema seguem a escolha do app; letra grande não corta os botões; TalkBack lê "Fulano, há 5 min: texto", "Atualizar" e "Publicar".
