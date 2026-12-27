-- Rollback de 20270103224000_fornecedores_lidos_direto.sql
-- Religa as tres rotinas antigas e desliga as novas. As tabelas sm_sitemap_paginas e xbz_ficha_falhas, os enderecos achados e as medidas ficam.
do $$
declare
  j record;
begin
  for j in select jobid, jobname from cron.job
            where jobname in ('sm-url-discover-search', 'sm-url-discover-collect', 'kit-ficha-fetch',
                              'sm-sitemap-pedir', 'sm-sitemap-colher', 'sm-paginas-pedir', 'sm-paginas-colher', 'xbz-ficha-pdf') loop
    perform cron.alter_job(j.jobid, active := j.jobname in ('sm-url-discover-search', 'sm-url-discover-collect', 'kit-ficha-fetch'));
  end loop;
end $$;
drop function if exists public.fn_xbz_ficha_registrar(text, text, text);
drop function if exists public.fn_xbz_fichas_a_ler(integer);
drop function if exists public.fn_xbz_ficha_falhou(text, text);
drop function if exists public.fn_sm_paginas_colher(integer);
drop function if exists public.fn_sm_codigo_da_pagina(text);
drop function if exists public.fn_sm_paginas_pedir(integer);
drop function if exists public.fn_sm_sitemap_colher();
drop function if exists public.fn_sm_sitemap_pedir();
