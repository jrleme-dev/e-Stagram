# 08 — Configurações da conta (perfil, foto, 2FA opcional)
Depende de: 02 (perfil, `atualizar_perfil`, 2FA), 05 (exclusão de conta e anonimização), 07 (limpeza por Edge Function).
Status: **implementado em 16/12/2026 (dev), aguardando o dono.**

## Entregue
- **Perfil**: `/configuracoes` ganhou o formulário (nome, @usuario com aviso de 30 dias, bio com contador, cargo, setor). Ação do servidor valida e chama `atualizar_perfil`; erros viram frases fixas.
- **Foto de perfil**: balde privado `avatares` (WebP ≤ 200 KB), reencode no servidor (quadrado 320 px, sem EXIF), RPCs `definir_avatar` e `remover_avatar`, rota `GET /avatar/<usuario>` (URL assinada de 5 min ou GIF transparente), componente `Avatar` com `usuario`, usado no post, perfil, comentários, lista de pessoas e cabeçalho.
- **2FA opcional**: seção que mostra a situação; "Ligar" leva ao fluxo existente e volta a `/configuracoes`; "Desligar" exige um código novo (só membros).
- **LGPD**: exclusão de conta e "apagar membro" incluem `avatares`; limpeza automática de fotos sem uso na Edge Function `limpar-instants` (redeploy).
- Migration `20261216012437_perfil_foto.sql`; testes `supabase/tests/perfil_foto.test.sql`, `features/perfil/foto.test.ts`, `e2e/configuracoes.spec.ts`.

## Fora (de propósito)
Recorte manual da foto, galeria de fotos, foto de capa, troca de e-mail e de senha (ficam para depois, se o dono quiser).
