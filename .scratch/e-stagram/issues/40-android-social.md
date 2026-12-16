# 40 — Android: sugestões/problemas, quem reagiu e presença (tickets 37–39 no app)

Status: implementado, testado em unidade e com APK de teste 0.3.0 (versionCode 3). Teste em aparelho: pendente (dono).

- Botão flutuante e itens do menu da conta ("Enviar sugestão ou problema", "Meus avisos"); formulário com tipo, título e descrição validados no cliente e no banco.
- "Quem reagiu": toque no resumo de reações (post e comentário) abre a lista com @usuário, nome e reação.
- Presença: bolinha verde cheia (online) ou cinza vazada (offline) nos avatares do feed, comentários, pessoas e perfil; batimento e consulta a cada 45 s só com o app visível; opção "Mostrar quando estou online" em Configurações.
- `app/build.gradle.kts`: o padrão agora é a produção (o dev foi descartado); o release continua recusando o endereço antigo.
- Nenhuma migration nova (usa as RPCs dos tickets 37–39).

Segurança verificada: só RPCs com allowlist de nomes e de códigos de erro; ids validados como UUID antes de sair; tipo de `quem_reagiu` restrito a post/comentário; `p_pagina` só sai se for caminho interno simples (teste achou e corrigiu `//host`, que passava); nomes exibidos como texto puro; presença consulta em lotes de até 100; falhas de rede da presença não derrubam o app.
