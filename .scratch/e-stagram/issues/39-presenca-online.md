# 39 — Bolinha online/offline

Pedido do dono. Bolinha verde cheia (online) e cinza vazada (offline) no avatar, no perfil, nas listas de pessoas, no autor do post e na lista de quem reagiu.

- Banco: `public.presenca` (RLS, sem acesso direto), `registrar_presenca` (grava no máximo a cada 20 s), `presencas_online(ids)` (até 100; online = batimento nos últimos 2 min), `definir_mostrar_presenca`, `minha_config_presenca`.
- Web: `features/presenca/` (provedor com batimento a cada 60 s só com a aba visível e consulta em lote a cada 45 s; bolinha; opção em Preferências → Status online).
- Privacidade: quem desliga "Mostrar quando estou online" aparece sempre offline para os outros. Padrão: mostrar. Decisão de projeto minha (LGPD), o dono pode mudar o padrão.
- Fora desta fatia: bolinha nos comentários (o comentário não traz o id do autor), "visto por último", Android.
