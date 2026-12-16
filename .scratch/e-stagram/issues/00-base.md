# 00 — Base: monorepo, Supabase dev e CI
Depende de: nada.
## Escopo
- Monorepo npm com `apps/web` (Next.js), `supabase/` e CI no GitHub Actions (lint, typecheck, build).
- Supabase dev (`fcobditnjyivfesshxio`, **descartado em 16/12/2026**; hoje só existe a produção) ligado ao repositório; variáveis em `.env.example`.
- Cliente Supabase (browser e servidor) em `apps/web/lib/supabase/`, lendo URL e chave publicável do ambiente.
- Projeto Supabase de produção criado só antes do primeiro convite real (decisão do dono).
## Pronto quando
- CI verde no `main`; `npm run dev` abre a página inicial; cliente Supabase faz uma chamada de saúde.
- Extensões necessárias habilitadas (ex.: `citext`) em migration versionada.
