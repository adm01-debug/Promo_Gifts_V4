-- Endereco real dos destinos do orcamento enviado (Champions e Singu), ainda DESLIGADOS.
--
-- Rollback: supabase/rollbacks/20270103150000_rollback.sql
--
-- Nasceram com endereco de mentira (placeholder.invalid). As duas entradas ja respondem 401 sem assinatura.
-- Ligar cada um depende da senha do par: gravar em vault como promo_eventos_champions / promo_eventos_singu
-- (e na lista PROMO_EVENTOS_WEBHOOK_SECRETS de quem recebe) e chamar eventos_destino_ativar(nome, true).
-- So troca o endereco de mentira; endereco ja cadastrado fica. Reaplicavel.

update public.evento_destinos d
   set url = v.url
  from (values
    ('champions', 'https://usyxfpqlsspldubptrdl.supabase.co/functions/v1/eventos-inbox'),
    ('singu', 'https://pgxfvjmuubtbowutlide.supabase.co/functions/v1/eventos-inbox')
  ) as v(nome, url)
 where d.nome = v.nome
   and d.url like 'https://placeholder.invalid/%';
