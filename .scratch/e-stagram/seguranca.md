# Registro de segurança

Itens conhecidos e pendentes. Formato: severidade, onde, impacto, o que falta, ticket responsável.

## Abertos

- **Média, CSP ausente** (`apps/web/next.config.ts`). Sem Content-Security-Policy, uma falha de XSS futura teria impacto maior. Hoje não há HTML de usuário (React escapa texto) e o único `dangerouslySetInnerHTML` injeta uma constante estática (`SCRIPT_TEMA`, sem dado do usuário). Falta: CSP com nonce por requisição (proxy/middleware, renderização dinâmica) e `frame-ancestors`; depois trocar o script de tema para usar o nonce. Ticket 02.
- **Baixa, `Strict-Transport-Security` com `includeSubDomains`** antes de existir domínio próprio. Revisar quando o domínio for definido; não usar `preload` sem decisão do dono. Ticket 06.
- **Baixa, busca de pessoas via `GET ?q=`** (`AppShell`, placeholder). O termo de busca vai na URL (logs, histórico, `Referer` atenuado por `strict-origin-when-cross-origin`). Decidir na fatia 4 entre busca só no cliente/POST ou aceitar. Ticket 04.
- **Informativa, rotas de prévia** (`src/app/(preview)`). Só existem em `next dev` ou com `PREVIEW_UI=1`. Garantir que a Vercel (Production e Preview) **não** defina `PREVIEW_UI`. Ticket 02 (remover as rotas quando o fluxo real existir).
- **Informativa, projeto Supabase sem tabelas** (dev). A chave publicável é pública por desenho; quem protege os dados é o RLS. Nenhuma tabela deve existir sem RLS e teste (regra do `CLAUDE.md`). Tickets 02 a 05.
- **Pendente de decisão (spec UI/UX, seção 14)**: política de cache privado de feed/mídia offline e TTL, cache isolado por conta. Ticket 06.

## Verificado na fatia 1

- Sem `service_role`, senhas ou tokens no repositório; `.env.example` só com URL e chave publicável.
- Cabeçalhos: `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options: DENY`, `Permissions-Policy`, `Strict-Transport-Security`, `Cross-Origin-Opener-Policy`; `X-Powered-By` removido.
- Fonte Inter servida localmente (sem requisição a terceiros).
- `npm audit --omit=dev`: 0 vulnerabilidades. Workflow com permissões mínimas (`contents: read`). Dependência interna resolvida por workspace (symlink), não pelo registro.
- Conteúdo de usuário renderizado como texto; links longos com quebra; nenhum HTML de usuário.
