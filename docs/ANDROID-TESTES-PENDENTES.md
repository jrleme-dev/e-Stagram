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
