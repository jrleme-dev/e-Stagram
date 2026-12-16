# 06 — Acabamento da PWA
Depende de: 05.
## Escopo
- PWA instalável (manifest, ícones, service worker), offline só de leitura com o último feed.
- Acessibilidade: contraste AA, teclado, leitor de tela, texto alternativo nas imagens.
- Revisão de estados vazio, carregamento, erro e offline em todas as telas.
- Assinar o plano Pro do Supabase e criar o projeto de produção antes do primeiro convite real.
## Pronto quando
- Lighthouse PWA e acessibilidade sem pendências críticas; checklist de produção cumprido.

## Status: pronto, aguardando o dono (15/12/2026)
- PWA: `manifest.webmanifest`, ícones (192, 512, maskable, apple), service worker que só guarda estáticos públicos e `/offline`; instalável (verificado no Chrome). Botão "Instalar" em Preferências, com instrução para iPhone.
- Offline só de leitura: último feed salvo só com texto, por conta, 24 h, apagado ao abrir `/entrar` (decisão do dono); escrita desabilitada sem conexão; sem fila de ações.
- Estados: erro (raiz, membro, admin), carregamento do admin, 404 global, banner de offline em todas as telas.
- Acessibilidade: Lighthouse 100 (acessibilidade e boas práticas) em feed, preferências e offline; axe WCAG 2.2 AA sem violações em celular e desktop, incluindo `/offline`.
- E2E novos: PWA/instalável/cache só estático e offline com limpeza ao sair. O Lighthouse atual não tem a categoria PWA; usado o diagnóstico de instalabilidade do próprio Chrome.
- **Checklist de produção** em `docs/PRODUCAO.md`. **Pendente do dono**: assinar o Supabase Pro e criar o projeto de produção (o desenvolvimento não faz cobrança nem aplica nada em produção).
- Detalhes de segurança em `seguranca.md` (seção da fatia 6).
