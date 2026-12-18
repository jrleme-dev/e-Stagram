-- Ticket 48e: nova versão do termo de uso e do aviso de privacidade (texto sobre Instants).
-- Aplicar ANTES de publicar a web (a tela de cadastro envia esta versão). As versões antigas continuam vigentes
-- para não quebrar cadastros em andamento durante o deploy.
insert into public.documento_legal (documento, versao) values
  ('termo_uso', '2026-12-19'),
  ('aviso_privacidade', '2026-12-19')
on conflict do nothing;
