# 41 — Ajustes de interface (17/12): spinner, cabeçalho do post, 2FA, Setor, ícones de foto, foto nos avatares do app

- **Spinner parado (web):** o anel de carregamento tem um lado aberto e, com "reduzir movimento" no aparelho, a regra global zerava a animação (parecia um "{"). Agora, nesse modo, vira um anel inteiro que pulsa em opacidade. Um só `Spinner` serve a todos os botões (Entrar, Verificar, Salvar perfil, notificações, Salvar/Excluir post etc.).
- **Cabeçalho do post (web e app):** Nome, @usuario, tempo e menu de três pontos; cargo embaixo. Web: novo `MenuAcoes` (menu acessível, teclado) com Editar/Excluir nos meus posts e Denunciar nos dos outros; `DialogoDenuncia` extraído e montado só quando aberto.
- **2FA (web e app):** escudo, título e texto centralizados, seis caixas para o código (colar e preenchimento automático funcionam) e botão Verificar, conforme a prancha. "Usar outro método" da prancha não entrou: não há 2FA alternativo na v1.
- **Setor (web e app):** lista DS, TI, SUP, COM, DP, DH, VEN (web: perfil e convite; app: perfil). O servidor recusa valor fora da lista; um setor antigo de texto livre continua aceito até ser trocado. Lista em `lib/setores.ts` e `ValidacaoPerfil.SETORES`.
- **Preferências (web e app):** Trocar foto e Remover foto viraram lápis e lixeira (rótulos acessíveis mantidos).
- **App, foto nos avatares:** o app só mostrava a foto na própria tela de Configurações. Agora `CarregadorImagens.avatar` busca o caminho (`perfil.avatar_path`, só no formato esperado), baixa por URL assinada de 60 s e guarda só em memória (8 MB); um pedido por perfil; o caminho é lembrado por 60 s e esquecido ao trocar a própria foto.

Segurança verificada: setor validado no servidor (não só no cliente); caminho do avatar validado por regex antes de virar URL; id de perfil validado como UUID; sem `dangerouslySetInnerHTML`; menu sem HTML do usuário; nenhuma migration nova.
