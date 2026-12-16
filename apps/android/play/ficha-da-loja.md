# Ficha da loja (Google Play) — e-Stagram

Textos prontos para colar no Play Console (idioma principal: português do Brasil).

**Nome do app** (até 30): `e-Stagram`

**Descrição curta** (até 80):
`A rede social fechada do nosso grupo: posts, imagens e conversas só entre convidados.`

**Descrição completa** (até 4000):
```
O e-Stagram é a rede social interna do nosso grupo: um espaço fechado, só por convite, para compartilhar ideias, novidades e conquistas do dia a dia.

• Feed cronológico, sem algoritmo: abas "Seguindo" e "Geral".
• Posts de até 280 caracteres com até 4 imagens.
• Curtidas, comentários e menções com @usuario.
• Instants: fotos de visualização única.
• Avisos de novos seguidores, curtidas e comentários.
• Leia o que já carregou mesmo sem internet.
• Privacidade e segurança: conta só por convite, verificação em duas etapas, dados protegidos e exclusão de conta quando você quiser.

A conta é criada pelo link de convite enviado pelo operador do grupo. Projeto independente e voluntário.
```
(Itens ainda não disponíveis no app, como Instants e avisos, só devem ficar na descrição quando estiverem prontos; para o teste interno, use a versão curta abaixo.)

**Descrição completa para o teste interno (só o que já existe):**
```
Rede social fechada do nosso grupo, só por convite. Nesta versão de teste: feed cronológico (Seguindo e Geral), leitura de posts com imagens, leitura offline do último feed carregado, entrada com e-mail e senha, verificação em duas etapas e recuperação de senha. Publicar, curtir e comentar ainda são feitos na versão web.
```

**Categoria:** Social · **Tags:** rede social · **Contato:** e-mail do operador (campo do Play Console; não vai para o repositório)

## Gráficos
- Ícone: `icone-512.png` (512×512, já pronto).
- Gráfico de recursos: `grafico-de-recursos-1024x500.png` (pronto).
- **Capturas de tela** (mínimo 2, celular): tire no aparelho depois de entrar com uma conta de teste (feed com imagens, barra inferior, tela de entrar). Proporção 9:16, PNG ou JPEG.

## Respostas do Play Console
**Política de privacidade:** URL pública da página `/privacidade` do site de produção.
**Acesso ao app:** *restrito*. Informe uma conta de teste (e-mail e senha) para o revisor do Google; crie-a por convite no projeto de produção e **não** use conta real nem a do operador.
**Anúncios:** não. **Público-alvo:** 18+ (grupo de colegas/empresa). **Classificação de conteúdo:** rede social com conteúdo gerado por usuários e denúncia; sem violência, sexo, jogos de azar ou drogas nos materiais do app.
**Exclusão de conta:** a conta é excluída pelo próprio membro em Configurações, na versão web (informe a URL `/configuracoes` do site de produção no formulário de exclusão de conta).

### Segurança dos dados (Data safety)
| Dado | Coletado | Compartilhado | Por quê | Opcional |
|---|---|---|---|---|
| E-mail | Sim | Não | Conta e login | Não |
| Nome e @usuário | Sim | Não | Perfil | Não |
| Fotos e conteúdo (posts, comentários, imagens) | Sim | Não | Funcionalidade do app | Sim |
| ID de usuário | Sim | Não | Conta | Não |
| Localização, contatos, SMS, histórico de navegação, saúde, financeiro | Não | — | — | — |
| Análise de uso, publicidade, diagnóstico de falhas (SDK de terceiros) | Não | — | — | — |
- Dados criptografados em trânsito: **sim** (somente HTTPS).
- A pessoa pode pedir a exclusão dos dados: **sim** (exclusão de conta apaga conta, posts, imagens e notificações).
- Quando o push (FCM) entrar: acrescentar "identificadores de dispositivo" (token de notificação).
