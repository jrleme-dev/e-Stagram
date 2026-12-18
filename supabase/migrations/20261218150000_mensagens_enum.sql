-- Ticket 48a: novo alvo de denúncia. Em arquivo próprio: o valor novo só pode ser usado depois que esta transação termina.
alter type public.alvo_denuncia add value if not exists 'mensagem';
