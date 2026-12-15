DESIGN SYSTEM / ESPECIFICAÇÃO DE IMPLEMENTAÇÃO

e-Stagram

**Especificação técnica de UI/UX**

Rede social fechada por convite • Web/PWA v1 • Android nativo na fase 2

Versão 1.0 da proposta \| 15 de dezembro de 2026

![Prancha conceitual em tema escuro: feed web e mobile, login, convite,
verificação em duas etapas, painel administrativo e paleta
visual.](media/image1.png){width="6.692913385826771in"
height="4.4619422572178475in"}

Figura 1. Conceito visual gerado na conversa; referência de direção
artística, não protótipo funcional nem desenho final em escala.

## Finalidade

Transformar o conceito visual em requisitos implementáveis, tokens
compartilháveis, componentes reutilizáveis, fluxos de navegação, regras
de interação e critérios de aceite para a fatia 1 e as fatias funcionais
seguintes.

  -----------------------------------------------------------------------
  **STATUS** Proposta para revisão do responsável pelo produto. As regras
  da especificação funcional v1 prevalecem sobre detalhes ilustrativos da
  prancha. Novas decisões de interface estão identificadas como
  propostas.
  -----------------------------------------------------------------------

  -----------------------------------------------------------------------

ESPECIFICAÇÃO UI/UX / 02

# Direção de produto e escopo

A experiência deve transmitir pertencimento, confiança e simplicidade. O
e-Stagram é independente da empresa, restrito a membros convidados e não
deve simular uma ferramenta corporativa oficial.

## Princípios de experiência

**Conteúdo primeiro ---** Feed cronológico, texto legível, mídia em
destaque e ações de interação discretas. Não usar placares, tendências
ou mecanismos de retenção artificial.

**Identidade própria ---** Violeta como assinatura; ciano como acento;
superfícies azul-noite no escuro e neutros frios no claro. Gradiente
apenas na marca e em áreas de apresentação.

**Previsibilidade ---** Rótulos explícitos, feedback imediato, estados
de carregamento locais e confirmação antes de ações irreversíveis.

**Privacidade visível ---** A interface informa que perfis são visíveis
aos membros e que o operador é independente; e-mail de terceiros aparece
apenas ao admin autorizado.

## Ajustes deliberados em relação à prancha

  -----------------------------------------------------------------------
  Elemento ilustrado    Especificação proposta
  --------------------- -------------------------------------------------
  **Sugestões para      Renomear para "Conheça pessoas"; prévia neutra do
  seguir**              diretório em ordem estável, sem recomendação
                        personalizada.

  **Mobile com busca,   Unificar em cinco destinos: Início, Pessoas,
  grupo e sino**        Publicar, Notificações, Perfil. Remover atalhos
                        duplicados.

  **"Usar outro método" Não exibir até existir método de recuperação
  no 2FA**              aprovado e implementado.

  **Ajuda e             Não criar módulo de suporte nem configurações
  configurações do      genéricas. Manter apenas destinos previstos.
  admin**               

  **Tema claro indicado Definir tokens claros neste documento; o conceito
  por ícone**           fornecido mostra principalmente o tema escuro.
  -----------------------------------------------------------------------

## Limites de escopo

Não incluir DM, repost, hashtags, menções, busca de posts, stories,
vídeo, GIF, áudio, perfis privados, algoritmo, push na v1, login
corporativo, moderadores, respostas encadeadas ou curtidas em
comentários. A marca e o nome permanecem provisórios.

ESPECIFICAÇÃO UI/UX / 03

# Identidade e tokens de cor

A paleta deriva da prancha. Os valores semânticos abaixo são decisões
propostas para implementação e contraste; não são uma extração pixel a
pixel da imagem.

  -----------------------------------------------------------------------------
  Token semântico        Claro        Escuro       Aplicação
  ---------------------- ------------ ------------ ----------------------------
  **bg.canvas**          #F5F6FA      #0D101C      Fundo da aplicação

  **bg.surface**         #FFFFFF      #171B2C      Card, painel, modal

  **bg.raised**          #F1F3F8      #22283B      Campos, hover neutro

  **text.primary**       #111827      #F8FAFC      Texto e título

  **text.secondary**     #475569      #CBD5E1      Metadados

  **text.muted**         #475569      #94A3B8      Texto auxiliar, placeholder

  **border.subtle**      #DDE2EA      #30364B      Divisão decorativa

  **border.control**     #64748B      #64748B      Contorno de controle

  **action.primary**     #7C3AED      #7C3AED      Botão preenchido

  **action.hover**       #6D28D9      #6D28D9      Botão hover

  **action.onPrimary**   #FFFFFF      #FFFFFF      Texto sobre primário

  **action.link**        #6D28D9      #C4B5FD      Link / aba selecionada

  **focus.ring**         #6D28D9      #C4B5FD      Anel de foco

  **accent.info**        #0E7490      #06B6D4      Informação / acento

  **status.success**     #166534      #22C55E      Sucesso

  **status.warning**     #92400E      #F59E0B      Alerta

  **status.error**       #B91C1C      #FB7185      Erro / ação destrutiva

  **social.like**        #B91C1C      #FB7185      Coração selecionado
  -----------------------------------------------------------------------------

## Marca e contraste

Logotipo: "e" estilizado branco em quadrado de cantos arredondados,
gradiente ciano--violeta--magenta. Assinatura e-Stagram. Produzir SVG
final e variantes monocromáticas; não recortar o mockup para uso em
produção. Cores originais #EF4444 e #64748B permanecem na paleta de
referência, mas não são usadas indiscriminadamente como texto.

Contrastes calculados para cores sólidas: branco sobre #7C3AED = 5,70:1;
#475569 sobre #F5F6FA = 7,02:1; #C4B5FD sobre #22283B = 7,93:1. Validar
todos os pares reais, inclusive hover, foco, transparências e controles.
No escuro, usar contorno de controle quando a cor do botão não
distinguir seu limite com contraste suficiente.

ESPECIFICAÇÃO UI/UX / 04

# Tipografia, espaço e componentes

Inter é a família proposta para as duas plataformas, com fallback
system-ui na web e fonte de sistema no Android quando necessário.
Medidas web em CSS px (texto preferencialmente em rem); Android em
dp/sp.

  ------------------------------------------------------------------------
  Token tipográfico Tamanho / linha  Peso       Uso
  ----------------- ---------------- ---------- --------------------------
  **display**       32 / 40          700        Acesso e apresentação

  **heading.lg**    24 / 32          700        Título de página

  **heading.md**    20 / 28          600        Título de seção

  **body**          16 / 24          400        Texto de posts e
                                                formulários

  **body.sm**       14 / 20          400--600   Descrição, botão,
                                                comentário

  **caption**       12 / 16          400--500   Data e metadado secundário
  ------------------------------------------------------------------------

  ------------------------------------------------------------------------
  Família         Valores propostos        Regra de uso
  --------------- ------------------------ -------------------------------
  **spacing**     4, 8, 12, 16, 20, 24,    Grade base 4; card 16/20;
                  32, 40, 48               página 16/24.

  **radius**      8, 12, 16, 24, full      Campo 12; card 16; avatar
                                           circular.

  **target**      44 web / 48 dp Android   Área interativa mínima do
                                           projeto.

  **icon**        20 e 24; traço 1,75--2   Ícones consistentes, sem texto
                                           embutido.

  **avatar**      32, 40, 48, 80, 96       Fallback com iniciais; imagem
                                           circular.

  **motion**      120, 180, 240 ms         Hover, transição de estados e
                                           modal; respeitar movimento
                                           reduzido.

  **elevation**   0, 1, 2, 3               Plano, card, menu, modal;
                                           bordas discretas, sombra só
                                           quando útil.
  ------------------------------------------------------------------------

## Componentes base

Button (primary, secondary, ghost, danger), IconButton, Input, Textarea,
Avatar, Badge, Tabs, Card, Dialog, Sheet, Menu, Toast, Banner, Skeleton,
EmptyState, ErrorState e Spinner. Todos aceitam estado desabilitado,
foco visível e acessibilidade; botões de envio também exibem
carregamento sem alterar largura.

  -----------------------------------------------------------------------
  **REGRA** Não usar cores literais nos componentes. Variantes semânticas
  consomem tokens, com mapeamento equivalente no MaterialTheme do
  Compose.
  -----------------------------------------------------------------------

  -----------------------------------------------------------------------

ESPECIFICAÇÃO UI/UX / 05

# Arquitetura de navegação responsiva

O feed preserva a mesma ordem de conteúdo e as mesmas ações em todos os
tamanhos de tela. A composição muda, não o modelo mental.

  -----------------------------------------------------------------------
  Viewport web     Composição proposta
  ---------------- ------------------------------------------------------
  **320--767 px**  Uma coluna, topo 56 px, margem 12--16 px. Barra
                   inferior fixa de 64 px + safe area. Composer compacto
                   abre tela/sheet; conteúdo sem rolagem horizontal.

  **768--1199 px** Rail de 72 px; feed flexível até 680 px centralizado.
                   Busca no topo; rótulos acessíveis e tooltip para
                   ícones. Sem coluna lateral de contexto.

  **≥1200 px**     Sidebar de 232--248 px, feed flexível máx. 680 px,
                   painel contextual de 280--304 px. Gaps 24 px; shell
                   máx. 1440 px, ajustável ao espaço disponível.

  **Android (fase  Classe compacta: bottom navigation; média/expandida:
  2)**             navigation rail quando adequado. Respeitar insets do
                   sistema e teclado.
  -----------------------------------------------------------------------

## Mapa de navegação proposto (Next.js)

  -------------------------------------------------------------------------
  Área               Rota                               Acesso
  ------------------ ---------------------------------- -------------------
  **Início**         /feed?tab=seguindo ou geral        Membro ativo

  **Pessoas**        /pessoas                           Membro ativo

  **Publicar /       /publicar; /post/\[id\]            Membro ativo
  post**                                                

  **Notificações**   /notificacoes                      Titular

  **Perfil /         /u/\[usuario\]; /perfil/editar     Membros / titular
  edição**                                              

  **Preferências**   /configuracoes                     Titular

  **Acesso**         /convite; /cadastro; /login; /2fa; Conforme etapa de
                     /termos                            autenticação

  **Admin**          /admin/denuncias; /admin/usuarios; Admin + 2FA
                     /admin/convites; /admin/auditoria  
  -------------------------------------------------------------------------

Topo desktop: marca, busca de pessoas, sino e avatar; sidebar: início,
pessoas, notificações, perfil e botão "Novo post", além de
preferências/instalação. Mobile: Início, Pessoas, Publicar, Notificações
e Perfil. O avatar abre preferências; o sino não é duplicado no topo.

Manter posição do feed ao retornar de um post, histórico de navegação,
aba ativa e foco. Publicar é ação (não aba persistente); após cancelar
ou enviar, retornar ao contexto de origem.

ESPECIFICAÇÃO UI/UX / 06

# Feed e criação de publicação

Tela principal da v1. A leitura do feed não deve ser interrompida por
novas publicações, publicidade, rankings ou mudança automática de
ordenação.

## FEED-01 \| Feed cronológico

**Cabeçalho ---** Abas Seguindo e Geral, indicador violeta, texto com
contraste e estado selecionado anunciado. Proposta: abrir em Geral no
primeiro acesso e manter última aba usada no dispositivo.

**Composição ---** Composer, aviso de novos posts quando aplicável,
lista de PostCard, carregador de próximas páginas. Painel desktop com
até três pessoas do diretório e bloco "Sobre o e-Stagram" com links
legais.

**Dados ---** Ordem decrescente de (created_at, id), cursor opaco e
página inicial proposta de 20 posts. Seguindo: autores seguidos e, como
proposta a validar, o próprio autor. Geral: posts visíveis de membros
ativos. Não reordenar curtidos.

**Tempo real ---** Mostrar "Ver novos posts" em vez de inserir no topo
automaticamente. Ao acionar, recarregar primeira página e focar o início
da lista; manter o contexto até a ação.

## POST-01 \| Composer

  ----------------------------------------------------------------------------
  Elemento                Comportamento e validação
  ----------------------- ----------------------------------------------------
  **Campo de texto**      Placeholder "O que você quer compartilhar?".
                          Contador 0/280, multilinha; próximo do limite,
                          alertar sem depender apenas de cor.

  **Anexar imagens**      Até 4 JPEG, PNG ou WebP. Miniaturas com remover e
                          editar texto alternativo; sem upload de GIF, áudio
                          ou vídeo.

  **Pré-processamento**   Redimensionar maior lado a 1600 px, remover EXIF,
                          alvo de \~5 MB/imagem conforme limite final do
                          backend. Mostrar progresso e erro por imagem.

  **Publicar**            Habilitar quando texto não vazio após trim ou houver
                          mídia válida (post só com mídia é proposta).
                          Bloquear duplicidade e desabilitar durante envio.

  **Cancelar / erro**     Preservar texto e anexos em memória durante falha;
                          confirmar descarte se houver alterações. Sem envio
                          enfileirado offline.

  **Sucesso**             Inserir somente após confirmação do servidor; manter
                          ordenação; fechar modal/sheet, restaurar foco e
                          anunciar sucesso.
  ----------------------------------------------------------------------------

Proposta de métrica: contar caracteres por pontos de código Unicode, de
forma consistente no cliente e no banco; validar contagem de emoji,
acentos combinados e limites 280/500/160 em testes. A regra final deve
ser aprovada antes das constraints.

ESPECIFICAÇÃO UI/UX / 07

# Post, mídia e comentários

PostCard é o núcleo do feed. Ele deve funcionar com texto, mídia ou
ambos, sem deslocamentos bruscos durante carregamento de imagens.

  -----------------------------------------------------------------------
  Componente         Especificação proposta
  ------------------ ----------------------------------------------------
  **PostHeader**     Avatar 40, nome, \@usuario, cargo/setor se
                     preenchidos, data relativa e horário absoluto
                     acessível. Menu contextual à direita.

  **PostBody**       16/24, quebras de linha preservadas, wrap de texto e
                     links longos. Mostrar "editado" após alteração de
                     texto; não renderizar HTML do usuário.

  **MediaGrid**      1 imagem: largura total, limite visual de altura 480
                     px e object-fit: contain. 2: duas colunas; 3: uma
                     maior + duas empilhadas; 4: grade 2×2. Espaço 4 px;
                     raio 12.

  **MediaViewer**    Abrir imagem em visualizador com próxima/anterior,
                     índice, fechar, gesto opcional e teclado. Sem
                     autoplay; texto alternativo ou rótulo neutro se
                     ausente.

  **PostActions**    Curtir/descurtir e comentar com contadores; coração
                     preenchido e aria-pressed quando ativo. Sem
                     compartilhar/repost na v1.

  **PostMenu**       Autor: editar (até 30 min) e excluir. Outros:
                     denunciar. Admin usa fluxo de moderação autorizado,
                     não controles de autor.
  -----------------------------------------------------------------------

## POST-02 \| Detalhe e comentários

Exibir post completo, lista de comentários em um único nível e composer
de comentário até 500 caracteres. Proposta: ordem dos comentários do
mais antigo ao mais novo; paginação progressiva. No envio, preservar
texto em caso de falha e não deslocar o foco. Cada comentário de
terceiro tem ação Denunciar; não criar replies nem curtidas.

## Regras críticas

**Edição ---** Janela de 30 minutos calculada no servidor; manter
imagens bloqueadas. Após expiração, ocultar/desabilitar editar e
informar se a tentativa concorrente for recusada.

**Exclusão ---** Confirmar "Excluir publicação?"; exclusão lógica
conforme backend. Retirar da lista após confirmação. Se o detalhe for
inacessível, mostrar estado genérico.

**Curtidas ---** Atualização otimista reversível; reconciliar contador e
estado pessoal com servidor em caso de concorrência ou falha. Limites de
30 posts/h e 10 comentários/min são verificados no banco; apresentar
mensagem clara sem contagem fictícia.

ESPECIFICAÇÃO UI/UX / 08

# Pessoas e perfil

O diretório é o mecanismo de descoberta da comunidade. O perfil é
público apenas dentro do grupo fechado; não usar exposição externa ou
indexação pública.

## DIR-01 \| Diretório de membros

**Busca ---** Campo "Buscar por nome ou \@usuário", debounce proposto de
300 ms, pesquisa case-insensitive, paginação e cancelamento de consultas
antigas. Não buscar e-mail, cargo ou texto de posts.

**Resultado ---** Avatar 48, nome, \@usuario, cargo/setor opcionais e
botão Seguir/Seguindo. Abrir perfil clicando nome/avatar. Ordenação
estável proposta por nome + id, sem ranking.

**Estados ---** Sem termo: lista inicial paginada. Sem resultado:
"Nenhuma pessoa encontrada." Excluir do diretório perfis não visíveis
conforme RLS; não revelar a existência de pessoas suspensas.

## PERF-01 \| Perfil público

**Cabeçalho ---** Avatar 96, nome, \@usuario, bio, cargo/setor quando
preenchidos, botão seguir/desseguir ou Editar perfil para titular. Sem
selo corporativo de verificação.

**Conteúdo ---** Contadores de seguidores e seguindo, se suportados pela
consulta; lista cronológica de posts do autor. Sem abas de curtidas,
mídia ou funcionalidades novas obrigatórias. Menu Denunciar perfil para
terceiros.

## PERF-02 \| Editar perfil

  -----------------------------------------------------------------------
  Campo              Regras
  ------------------ ----------------------------------------------------
  **Foto**           Prévia, trocar e remover (proposta). Reutilizar
                     pipeline de mídia com limites de avatar a definir.

  **Nome**           Obrigatório na interface como proposta; tamanho
                     máximo a definir em contrato.

  **\@usuario**      3--20 caracteres; regex \^\[a-z0-9\_\]{3,20}\$;
                     disponibilidade no servidor, única sem distinção de
                     caixa; alteração a cada 30 dias.

  **Bio**            Até 160 caracteres; contador visível.

  **Cargo / setor**  Opcionais, livres e não verificados; limites máximos
                     a definir.

  **Salvar**         Detectar alterações, validar inline e confirmar
                     descarte ao sair com dados não salvos. Não expor
                     e-mail do membro a terceiros.
  -----------------------------------------------------------------------

Ação de seguir é unilateral, sem solicitação ou aprovação. Em falha,
restaurar estado anterior; a própria pessoa não pode seguir a si mesma.

ESPECIFICAÇÃO UI/UX / 09

# Acesso, convite e segurança

O fluxo de entrada combina acolhimento visual com proteção efetiva. O
fundo pode usar gradiente discreto; campos e textos ficam em superfícies
opacas.

  -----------------------------------------------------------------------
  Tela / ID           Especificação
  ------------------- ---------------------------------------------------
  **AUTH-01 •         Página com marca, explicação de acesso restrito e
  Convite**           CTA "Criar conta". Validar token no servidor: uso
                      único, 7 dias. Proposta: associar convite ao e-mail
                      destinatário.

  **AUTH-02 •         E-mail, senha e confirmação, nome e \@usuario
  Cadastro**          conforme etapa. Senha mín. 8 caracteres,
                      mostrar/ocultar senha; permitir colar e
                      gerenciadores. Não permitir entrada sem convite
                      válido.

  **AUTH-03 • Login** E-mail e senha; botão Entrar, erros genéricos para
                      credenciais inválidas. "Esqueci minha senha" como
                      fluxo proposto, condicionado à política de
                      recuperação definida.

  **AUTH-04 • 2FA**   Admin: obrigatório, sem acesso a funções protegidas
                      sem verificação. Membros: opcional. Código TOTP de
                      6 dígitos como proposta; campo único semântico com
                      visual segmentado, colagem e mensagem de erro.

  **AUTH-05 •         Termo de uso e aviso de privacidade acessíveis
  Consentimento**     antes de prosseguir, versão e data, aceite
                      explícito não pré-marcado. Registrar consentimento
                      no servidor; não tratar aceite como autorização
                      genérica para outros usos.

  **AUTH-06 • Perfil  Nome e \@usuario; foto, bio, cargo e setor
  inicial**           opcionais. CTA "Entrar no e-Stagram" após campos
                      obrigatórios, estado de conta ativa e consentimento
                      confirmado.
  -----------------------------------------------------------------------

## Estados e navegação

Convite inválido, expirado ou usado: mensagem neutra, ação "Solicitar
novo convite ao operador" por canal a definir, sem revelar e-mail.
Sessão expirada: retornar ao login. Conta desativada: impedir uso,
revogar sessão e apresentar canal de contato definido pelo operador.

Card de acesso: largura máx. 440 px, padding 24--32, campos de 48 px,
labels persistentes, CTA em largura total. Mobile ocupa área útil;
teclado nunca cobre CTA/foco. Recuperação, reenvio e método alternativo
de 2FA não devem aparecer sem implementação aprovada.

  -----------------------------------------------------------------------
  **SEGURANÇA** RLS, Auth e servidor são a autoridade. Validar etapa,
  sessão, perfil ativo e, para admin, nível de autenticação exigido.
  Redirecionamentos no cliente são apenas uma camada de UX.
  -----------------------------------------------------------------------

  -----------------------------------------------------------------------

ESPECIFICAÇÃO UI/UX / 10

# Notificações e preferências

As notificações da v1 existem apenas dentro do aplicativo. O design
deixa clara a diferença entre atividades sociais e avisos de moderação.

## NOT-01 \| Central de notificações

  -----------------------------------------------------------------------
  Tipo               Apresentação
  ------------------ ----------------------------------------------------
  **Novo seguidor**  Avatar, nome, texto "começou a seguir você", data e
                     link para perfil.

  **Curtida**        Agrupar por post; exemplo "Mariana e outras 3
                     pessoas curtiram sua publicação". Contagem fornecida
                     pelo servidor.

  **Comentário**     Autor, trecho limitado do comentário quando
                     autorizado, data e destino do post.

  **Moderação**      Ícone de escudo, mensagem clara sobre decisão e
                     motivo quando aplicável; destino protegido, sem
                     revelar denunciante.
  -----------------------------------------------------------------------

Ordem mais recente primeiro; estado não lido com ponto +
texto/semântica. Cabeçalho com "Marcar tudo como lido"; ao abrir item,
marcar como lido (proposta). Badge no destino de navegação, limite
visual 99+ e rótulo acessível com contagem. Notificações removidas pelo
servidor após 90 dias; destino indisponível recebe estado genérico.

Realtime atualiza contadores e lista; reconectar e refazer consulta em
retorno ao foco. Não anunciar cada evento repetidamente ao leitor de
tela. No offline, não simular leitura persistida.

## SET-01 \| Preferências e conta

  -----------------------------------------------------------------------
  Grupo              Itens
  ------------------ ----------------------------------------------------
  **Aparência**      Claro, Escuro, Sistema (padrão proposto); persistir
                     localmente e atualizar sem flash de tema.

  **Segurança**      Estado do 2FA, ativação/desativação para membro
                     conforme regras; admin não desativa enquanto mantém
                     papel.

  **Privacidade**    Termo de uso, aviso de privacidade, pedido de
                     exclusão total; indicar processo e status somente se
                     sustentado pelo backend.

  **Aplicativo**     Instalar PWA quando suportado; instrução contextual
                     quando não houver prompt nativo.

  **Sessão**         Sair com limpeza de cache privado e dados locais.
                     Sem push e sem configurações de mensagens na v1.
  -----------------------------------------------------------------------

ESPECIFICAÇÃO UI/UX / 11

# Governança e administração

Painel separado visualmente da experiência social, com identidade comum
e ênfase em rastreabilidade. O único admin é o operador autenticado com
2FA.

## GOV-01 \| Denunciar conteúdo ou perfil

Menu contextual → Denunciar → modal/sheet com alvo identificado, motivo
obrigatório e campo de detalhe opcional (categorias e limites a aprovar)
→ Revisar/Enviar → confirmação "Denúncia enviada". Não remover o
conteúdo automaticamente para toda a comunidade. Prevenir envio
duplicado e não expor identidade do denunciante ao denunciado.

  -----------------------------------------------------------------------
  Tela / ID            Interface e comportamento
  -------------------- --------------------------------------------------
  **ADM-01 •           Fila com tipo (post, comentário, perfil), motivo,
  Denúncias**          data e estado. Filtros por estado/tipo; lista em
                       mobile e tabela no desktop. Detalhe mostra alvo
                       autorizado e histórico; decisões exigem motivo.

  **ADM-02 •           Busca nome/@usuario/e-mail apenas admin; status
  Usuários**           ativo/desativado, detalhe, suspender/reativar e
                       offboarding. Não expor e-mail nos componentes
                       públicos.

  **ADM-03 •           E-mail, status, data de criação/expiração; criar
  Convites**           convite por e-mail, feedback de envio e estados
                       usado/expirado. Revogar/reemitir são propostas a
                       validar antes de exibir.

  **ADM-04 •           Lista somente leitura com data, operador, ação,
  Auditoria**          alvo e motivo, filtros e paginação. Não mostrar
                       token, credencial ou segredo.

  **ADM-05 •           Confirmação explícita de desativação, revogação de
  Offboarding**        sessão e ocultação de conteúdo por padrão.
                       Anonimizar/apagar em fluxo separado, com impacto e
                       motivo. Sem promessa de exclusão antes da
                       conclusão.
  -----------------------------------------------------------------------

## Decisões e feedback

Estados propostos da fila: Pendente, Em análise e Resolvida, com
resultado separado (remoção, manutenção, suspensão ou outra ação
prevista). Usar badges com texto e cor; estados reais dependem do
contrato do banco. Toda ação administrativa autorizada registra motivo e
log_auditoria na mesma operação lógica. Falha não pode exibir sucesso.

  -----------------------------------------------------------------------
  **BARREIRA** Ocultar o menu Admin de membros comuns, bloquear rotas e
  operações sem autorização no servidor/RLS e exigir 2FA. A interface
  nunca usa service_role ou chaves privilegiadas.
  -----------------------------------------------------------------------

  -----------------------------------------------------------------------

ESPECIFICAÇÃO UI/UX / 12

# Estados, feedback e acessibilidade

Todas as telas possuem estados de carregamento, vazio, erro e offline
quando aplicáveis. WCAG 2.2 AA é a meta web proposta para materializar o
requisito AA da v1.

  -----------------------------------------------------------------------
  Estado             Comportamento
  ------------------ ----------------------------------------------------
  **Carregamento**   Skeleton com geometria aproximada em feed/listas;
                     spinner local em CTA. Evitar mudança de layout;
                     aria-busy quando aplicável.

  **Vazio**          Título explicativo, texto breve e ação relevante.
                     Seguindo sem posts: "Conheça pessoas" ou "Ver feed
                     geral". Sem notificações: mensagem sem CTA
                     artificial.

  **Erro             Mensagem junto ao contexto, "Tentar novamente",
  recuperável**      preservar entradas; não expor códigos SQL, tokens ou
                     stack trace.

  **Offline**        Banner "Você está offline. Exibindo o último feed
                     salvo." Somente leitura do cache autorizado;
                     bloquear envio, curtida, seguir e moderação. Sem
                     fila de ações.

  **Sem cache /      Estado específico e opção de tentar
  acesso negado**    novamente/conectar. Não revelar conteúdo, e-mail ou
                     existência de alvo indisponível.

  **Sucesso /        Toast com anúncio polido + feedback persistente
  limite**           quando necessário. Limites do servidor: informar
                     restrição e tempo de espera somente se disponível.
  -----------------------------------------------------------------------

## Requisitos de acessibilidade

Contraste: texto normal ≥ 4,5:1, texto grande ≥ 3:1, informação visual
necessária em controles ≥ 3:1. Usar foco visível de 2 px com offset, sem
obstrução por barras fixas; alvo do projeto 44 px web/48 dp Android.
Testar zoom 200% e reflow a 320 CSS px, sem rolagem horizontal do
conteúdo principal.

Web: HTML semântico, landmarks, link "Pular para o conteúdo", labels
persistentes, mensagens ligadas ao campo, ordem de Tab lógica, Esc para
fechar diálogos e retorno de foco. Tabs com teclado, modais com foco
contido, menus com navegação coerente; não usar aria-label genérico
quando houver rótulo visível.

Android: semântica Compose, contentDescription em ícones relevantes,
estado anunciado no TalkBack, ajuste de fonte, insets e retorno do foco.
Respeitar redução de movimento; não depender de cor, gesto, hover ou
imagem para transmitir informação.

Imagens sem alt informado: apresentar descrição neutra como "Imagem 1 de
3 da publicação", sem inventar conteúdo; oferecer campo opcional de
texto alternativo no composer. Imagens decorativas não recebem anúncio
redundante.

ESPECIFICAÇÃO UI/UX / 13

# Arquitetura de implementação

Um design system agnóstico de plataforma deve ser a fonte de verdade
visual. A web é a entrega inicial; Android consome o mesmo contrato de
tokens na fase 2.

  -----------------------------------------------------------------------------------
  Caminho proposto                      Responsabilidade
  ------------------------------------- ---------------------------------------------
  **packages/design-tokens/**           tokens.json canônico: cores por tema,
                                        tipografia, espaço, raio, elevação e
                                        movimento. Gerar CSS vars e Kotlin; versionar
                                        e testar consistência.

  **apps/web/src/components/ui/**       Primitivos acessíveis, variantes e estados
                                        sem dependência de regras de negócio.

  **apps/web/src/components/social/**   PostCard, MediaGrid, Composer, CommentList,
                                        FollowButton, NotificationRow, ProfileHeader.

  **apps/web/src/features/**            Módulos feed, auth, profile, directory,
                                        moderation; hooks, adaptadores, schemas e
                                        orquestração.

  **apps/web/src/app/**                 Rotas, layouts, guards e composição de
                                        páginas Next.js. Server/client components
                                        conforme necessidade de interação.

  **apps/android/ (fase 2)**            MaterialTheme, composables equivalentes e
                                        camada de estado Kotlin. Não duplicar valores
                                        dos tokens manualmente.

  **supabase/**                         Migrations, RLS, testes, RPC/Edge Functions e
                                        Storage privado. UI nunca substitui
                                        autorização.
  -----------------------------------------------------------------------------------

## Contratos e dados de interface

Feed: post, post_imagem, perfil, seguidor e curtida; detalhe:
comentario. Diretório/perfil: perfil, seguidor e post. Notificações:
notificacao. Acesso: convite, consentimento, perfil e Auth. Admin:
denuncia, perfil, convite e log_auditoria. Consultas expõem DTOs mínimos
por papel, sem e-mail em resposta pública. Estado de UI distingue
idle/loading/success/empty/error/offline.

Mídia: bucket privado e URLs assinadas com expiração; tratar renovação
online. Cache de feed isolado por conta e ambiente, sem cache
compartilhado de respostas autenticadas. Limpar ao sair/trocar conta e
ao detectar revogação. Offline não confirma autorização atual; proposta:
definir TTL curto e política explícita para mídia privada antes de
ativar cache de imagens.

Tema: preferir tokens semânticos em CSS custom properties e geração
Kotlin; usar preferência local + prefers-color-scheme, resolver antes da
primeira pintura. Realtime restrito às notificações e ao aviso de novos
posts. O restante é consulta/mutação com invalidação de cache.

ESPECIFICAÇÃO UI/UX / 14

# Plano de entrega e critérios de aceite

A fatia de design deve produzir uma base reutilizável e verificável
antes das telas funcionais. A prontidão do layout não depende de acesso
aos ambientes de produção.

  -----------------------------------------------------------------------
  Fatia             Entrega UI/UX
  ----------------- -----------------------------------------------------
  **1 • Design**    Tokens claro/escuro/sistema, logo provisório em
                    vetor, componentes base, catálogo visual de estados,
                    shell responsivo e dados fictícios.

  **2 • Acesso**    Convite, cadastro, login, 2FA, termo e perfil
                    inicial; estados de sessão e erro.

  **3 • Publicar**  Composer, cards, mídia, feed duplo, perfil público,
                    edição e exclusão.

  **4 •             Diretório, seguir, curtir, comentários e
  Interações**      notificações.

  **5 •             Denúncia, painel, usuários, convites e auditoria;
  Governança**      confirmação de ações críticas.

  **6 • PWA**       Instalação, offline leitura, acessibilidade, revisão
                    visual e desempenho.

  **Fase 2**        Compose e push conforme especificação futura;
                    reutilizar tokens e comportamento.
  -----------------------------------------------------------------------

## Checklist de aceite e testes

**AC-01 • Visual ---** Capturas 320, 390, 768, 1024, 1280 e 1440 px em
claro/escuro; sem clipping, overflow, salto relevante ou controles
cobertos.

**AC-02 • Acessibilidade ---** Verificar contraste, teclado, zoom,
leitura de estados e redução de movimento; TalkBack na fase 2. Auditoria
automatizada + validação manual.

**AC-03 • Regras ---** Testar limites e edição de 30 min, convite de 7
dias/uso único, \@usuario de 30 dias, bloqueio offline, exclusão lógica
e visibilidade; SQL/RLS para cada fatia que cria tabela.

**AC-04 • E2E ---** Playwright nos quatro fluxos previstos: convite,
cadastro, postar e denunciar. Unitários para lógica pura; catálogo
visual para componentes e estados.

**AC-05 • Segurança ---** Verificar e-mail restrito, mídia privada, 2FA
admin, offboarding, cache segregado, ausência de segredos e ações
auditadas.

## Pendências para aprovação

Logo definitivo, política de recuperação e 2FA, categorias/limites de
denúncia, nome/cargo/setor/avatar, vínculo convite--e-mail, posts só com
mídia, inclusão do próprio autor em Seguindo, contagem Unicode e
política de cache privado. Nenhuma destas propostas deve alterar
unilateralmente regras aprovadas.

ESPECIFICAÇÃO UI/UX / 15

# Referências e decisões de projeto

A especificação distingue o que foi confirmado pelo produto, o que foi
observado na prancha e o que foi definido como proposta técnica.

## Fontes de requisitos

**R1 --- e-Stagram --- Especificação v1 ---** Documento fornecido pelo
usuário, decisões confirmadas em 15/12/2026, seções 1--7. Fonte
normativa para escopo, segurança, limites e fases.

**R2 --- Prancha conceitual e-Stagram ---** Imagem gerada nesta
conversa, reproduzida na Figura 1. Fonte visual para identidade,
composição, tipografia e superfícies; não define requisitos funcionais
novos.

**R3 --- W3C WCAG 2.2 ---** Web Content Accessibility Guidelines (WCAG)
2.2. Critérios 1.4.3, 1.4.11, 1.4.4, 1.4.10, 2.4.7, 2.4.11 e 2.5.8.
https://www.w3.org/TR/WCAG22/ (consultado em 15/12/2026).

## Índice de referência rápida

  -----------------------------------------------------------------------
  Página       Conteúdo
  ------------ ----------------------------------------------------------
  **02**       Direção de produto e escopo

  **03--04**   Cores, tipografia, espaçamento e componentes

  **05**       Navegação e responsividade

  **06--08**   Feed, postagem, mídia, comentários, pessoas e perfil

  **09--10**   Acesso, 2FA, consentimento, notificações e preferências

  **11--12**   Governança, estados de interface e acessibilidade

  **13--14**   Arquitetura de implementação e critérios de aceite

  **15**       Fontes e limitações
  -----------------------------------------------------------------------

## Limitações e status da implementação

O documento não contém arquivos Figma, vetores finais, código
executável, protótipo interativo ou evidência de testes em aplicação
real. O conceito é estático; dimensões, rotas, componentes, tema claro e
decisões complementares são especificados aqui como propostas de
engenharia. Os contrastes exemplificados foram calculados para pares de
cores sólidos; a conformidade completa precisa ser verificada na
implementação.

Nenhum acesso ao repositório ou ao Supabase foi realizado nesta tarefa,
e nenhuma alteração de código, banco ou ambiente foi efetuada. O status
informado na especificação funcional permanece como referência, sem
confirmação independente.

  -----------------------------------------------------------------------
  **PRÓXIMO MARCO** Aprovar as decisões pendentes e implementar a fatia 1
  com o catálogo de componentes e tokens. Usar o mesmo documento como
  referência de revisão nas fatias 2 a 6.
  -----------------------------------------------------------------------

  -----------------------------------------------------------------------
