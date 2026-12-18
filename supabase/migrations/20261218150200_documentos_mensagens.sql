-- Ticket 48: nova versão do termo de uso e do aviso de privacidade (texto sobre mensagens diretas, push e denúncia).
-- Aplicar ANTES de publicar a web (a tela de cadastro envia esta versão). As versões antigas continuam vigentes
-- para não quebrar cadastros em andamento durante o deploy.
insert into public.documento_legal (documento, versao) values
  ('termo_uso', '2026-12-18'),
  ('aviso_privacidade', '2026-12-18')
on conflict do nothing;
