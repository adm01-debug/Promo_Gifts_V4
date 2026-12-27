-- Fornecedores lidos direto, sem servico de leitura no meio.
--
-- Rollback: supabase/rollbacks/20270103224000_rollback.sql
--
-- So Marcas: a pagina de produto novo passa a sair do mapa do proprio site e do codigo impresso na pagina.
-- XBZ: a medida das pecas de kit novo passa a sair do PDF da ficha, lido pela funcao xbz-ficha-pdf.
-- As tres rotinas antigas ficam desligadas, com o codigo guardado. Nenhum dado e apagado. Reaplicavel.
-- Publicar antes a funcao xbz-ficha-pdf; sem ela a rotina so recebe 404 e nada muda.

create table if not exists public.sm_sitemap_paginas (
  site_id    integer primary key,
  slug       text not null,
  codigo     text,
  req_id     bigint,
  pedido_em  timestamptz,
  tentativas integer not null default 0,
  visto_em   timestamptz not null default now(),
  lido_em    timestamptz
);
alter table public.sm_sitemap_paginas enable row level security;
revoke all on public.sm_sitemap_paginas from anon, authenticated;
grant all on public.sm_sitemap_paginas to service_role;
-- Sem policy de propósito: só rotina de servidor lê e grava.

create or replace function public.fn_sm_sitemap_pedir()
returns bigint language plpgsql security definer set search_path to 'pg_catalog', 'public', 'net', 'pg_temp' as $fn$
declare v_req bigint;
begin
  select net.http_get(url := 'https://www.somarcas.com.br/STMP_NEW/nsitemap.xml',
                      timeout_milliseconds := 60000) into v_req;
  insert into system_settings (key, value) values ('sm_sitemap_pedido', jsonb_build_object('req', v_req, 'em', now()))
    on conflict (key) do update set value = excluded.value;
  return v_req;
end $fn$;

create or replace function public.fn_sm_sitemap_colher()
returns jsonb language plpgsql security definer set search_path to 'pg_catalog', 'public', 'net', 'pg_temp' as $fn$
declare v_req bigint; v_status integer; v_xml text; v_total integer; v_novas integer;
begin
  select (value ->> 'req')::bigint into v_req from system_settings where key = 'sm_sitemap_pedido';
  if v_req is null then return jsonb_build_object('estado', 'sem_pedido'); end if;
  select status_code, content into v_status, v_xml from net._http_response where id = v_req;
  if not found then return jsonb_build_object('estado', 'aguardando'); end if;
  if v_status is distinct from 200 then
    raise exception 'Mapa da Só Marcas respondeu %.', coalesce(v_status::text, 'sem resposta');
  end if;
  select count(*) into v_total
    from regexp_matches(v_xml, '<loc>https?://www\.somarcas\.com\.br/(\d+)/produto/([a-z0-9-]+)', 'g');
  if v_total < 500 then
    raise exception 'Mapa da Só Marcas com só % produtos: formato mudou ou resposta incompleta.', v_total;
  end if;
  with lidos as (
    select distinct on (m[1]) m[1]::integer as site_id, m[2] as slug
    from regexp_matches(v_xml, '<loc>https?://www\.somarcas\.com\.br/(\d+)/produto/([a-z0-9-]+)', 'g') m
  ), gravados as (
    insert into sm_sitemap_paginas (site_id, slug) select site_id, slug from lidos
    on conflict (site_id) do update set slug = excluded.slug, visto_em = now()
    returning (xmax = 0) as nova
  )
  select count(*) filter (where nova) into v_novas from gravados;
  return jsonb_build_object('no_mapa', v_total, 'novas', v_novas);
end $fn$;

-- Abre só página que ninguém confirmou: fora de sm_site_url_map e ainda sem código lido.
create or replace function public.fn_sm_paginas_pedir(p_limite integer default 5)
returns integer language plpgsql security definer set search_path to 'pg_catalog', 'public', 'net', 'pg_temp' as $fn$
declare r record; v_n integer := 0;
begin
  -- a resposta fica guardada 6 h e some se o banco reinicia: o pedido perdido volta para a fila e nao conta como tentativa
  update sm_sitemap_paginas s set req_id = null, tentativas = greatest(s.tentativas - 1, 0)
   where s.req_id is not null and s.pedido_em < now() - interval '1 hour'
     and not exists (select 1 from net._http_response h where h.id = s.req_id);
  for r in
    select s.site_id, s.slug from sm_sitemap_paginas s
    where s.codigo is null and s.req_id is null and s.tentativas < 3
      and not exists (select 1 from sm_site_url_map k where k.site_id = s.site_id)
    order by s.site_id desc limit greatest(1, least(p_limite, 20))
  loop
    update sm_sitemap_paginas
       set req_id = net.http_get(url := format('https://www.somarcas.com.br/%s/produto/%s', r.site_id, r.slug),
                                 timeout_milliseconds := 30000),
           pedido_em = now(), tentativas = tentativas + 1
     where site_id = r.site_id;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $fn$;

create or replace function public.fn_sm_codigo_da_pagina(p_html text)
returns text language sql immutable set search_path to 'pg_catalog', 'public', 'pg_temp' as $fn$
  -- O código do próprio produto aparece várias vezes; os relacionados, uma ou duas.
  select m[1] from regexp_matches(p_html, '\m([A-Z]{2}-[0-9][0-9A-Z]{4}(?:-[0-9A-Z]{2,4})?)\M', 'g') m
  group by m[1] having count(*) >= 3 order by count(*) desc, m[1] limit 1
$fn$;

create or replace function public.fn_sm_paginas_colher(p_limite integer default 20)
returns jsonb language plpgsql security definer set search_path to 'pg_catalog', 'public', 'net', 'pg_temp' as $fn$
declare
  v_sup constant uuid := '841cd690-210a-422a-908c-7676828db272';
  r record; v_cod text; v_lidas integer := 0; v_ligadas integer := 0; v_n integer;
begin
  for r in
    select s.site_id, s.slug, h.status_code, h.content
    from sm_sitemap_paginas s join net._http_response h on h.id = s.req_id
    where s.req_id is not null order by s.site_id limit greatest(1, least(p_limite, 50))
  loop
    v_cod := case when r.status_code = 200 then fn_sm_codigo_da_pagina(r.content) end;
    update sm_sitemap_paginas
       set req_id = null, codigo = v_cod, lido_em = case when v_cod is not null then now() end
     where site_id = r.site_id;
    v_lidas := v_lidas + 1;
    continue when v_cod is null;
    -- Só troca endereço que a coleta nunca confirmou.
    update sm_site_url_map k
       set site_id = r.site_id, slug = r.slug, source = 'sitemap', confidence = 'high',
           search_status = 'done', last_verified_at = now(), updated_at = now()
     where k.supplier_id = v_sup and k.codigo = v_cod
       and (k.site_id is null or not exists (
         select 1 from supplier_products_raw b
         where b.supplier_id = v_sup and b.supplier_reference = k.codigo and b.site_status = 'processed'));
    get diagnostics v_n = row_count;
    if v_n > 0 then
      v_ligadas := v_ligadas + 1;
      update supplier_products_raw set site_status = 'pending'
       where supplier_id = v_sup and supplier_reference = v_cod and site_status is distinct from 'processed';
    end if;
  end loop;
  return jsonb_build_object('lidas', v_lidas, 'ligadas', v_ligadas);
end $fn$;

revoke all on function public.fn_sm_sitemap_pedir(), public.fn_sm_sitemap_colher(), public.fn_sm_paginas_pedir(integer),
  public.fn_sm_paginas_colher(integer), public.fn_sm_codigo_da_pagina(text) from public, anon, authenticated;
grant execute on function public.fn_sm_sitemap_pedir(), public.fn_sm_sitemap_colher(), public.fn_sm_paginas_pedir(integer),
  public.fn_sm_paginas_colher(integer), public.fn_sm_codigo_da_pagina(text) to service_role;

-- XBZ: ficha que nao abriu nao pode travar as outras: vai para o fim da fila e para na quinta falha
create table if not exists public.xbz_ficha_falhas (
  product_sku text primary key,
  tentativas  integer not null default 1,
  ultimo_erro text,
  ultima_em   timestamptz not null default now()
);
alter table public.xbz_ficha_falhas enable row level security;
revoke all on public.xbz_ficha_falhas from public, anon, authenticated, service_role;
grant select on public.xbz_ficha_falhas to service_role;

create or replace function public.fn_xbz_ficha_falhou(p_sku text, p_erro text)
returns void language sql security definer set search_path to 'pg_catalog', 'public', 'pg_temp' as $fn$
  insert into xbz_ficha_falhas (product_sku, ultimo_erro) values (p_sku, left(p_erro, 300))
  on conflict (product_sku) do update set tentativas = xbz_ficha_falhas.tentativas + 1, ultimo_erro = excluded.ultimo_erro, ultima_em = now()
$fn$;
revoke all on function public.fn_xbz_ficha_falhou(text, text) from public, anon, authenticated;
grant execute on function public.fn_xbz_ficha_falhou(text, text) to service_role;

-- XBZ: kits sem medida por peca que ainda nao tiveram a ficha lida
create or replace function public.fn_xbz_fichas_a_ler(p_limite integer default 10)
returns table (product_sku text, url text)
language sql stable security definer set search_path to 'pg_catalog', 'public', 'pg_temp' as $fn$
  select q.product_sku::text, q.ficha_pdf_url
    from v_xbz_ficha_parse_queue q
    left join xbz_ficha_falhas f on f.product_sku = q.product_sku
   where q.prioridade = 1 and q.ficha_pdf_url is not null and coalesce(f.tentativas, 0) < 5
     and not exists (select 1 from kit_component_ficha_staging s
                      where s.product_sku = q.product_sku and s.source in ('xbz_ficha_pdf', 'xbz_ficha_pdf_jina', 'xbz_site_jina'))
   order by coalesce(f.tentativas, 0), q.n_dim_heuristicas desc, q.product_sku
   limit greatest(1, least(p_limite, 30))
$fn$;

create or replace function public.fn_xbz_ficha_registrar(p_sku text, p_texto text, p_url text)
returns integer language plpgsql security definer set search_path to 'pg_catalog', 'public', 'pg_temp' as $fn$
declare v_n integer;
begin
  if nullif(btrim(p_texto), '') is null then
    raise exception 'Ficha % sem texto.', p_sku using errcode = '22023';
  end if;
  v_n := fn_parse_ficha_tecnica_text(p_sku, p_texto, p_url, 'xbz_ficha_pdf');
  if v_n = 0 then
    -- lida e sem medida por peca: nao ler de novo
    insert into kit_component_ficha_staging (product_sku, piece_label, source, source_url, match_status, notes)
    values (p_sku, '__sem_medidas_por_peca__', 'xbz_ficha_pdf', p_url, 'skipped', 'ficha sem tabela por peca');
  else
    perform fn_promote_kit_ficha_staging(p_sku);
  end if;
  return v_n;
end $fn$;
revoke all on function public.fn_xbz_fichas_a_ler(integer), public.fn_xbz_ficha_registrar(text, text, text) from public, anon, authenticated;
grant execute on function public.fn_xbz_fichas_a_ler(integer), public.fn_xbz_ficha_registrar(text, text, text) to service_role;

-- agenda
select cron.alter_job(cron.schedule('sm-sitemap-pedir', '20 6 * * *', 'select public.fn_sm_sitemap_pedir()'), active := true);
select cron.alter_job(cron.schedule('sm-sitemap-colher', '30 6 * * *', 'select public.fn_sm_sitemap_colher()'), active := true);
select cron.alter_job(cron.schedule('sm-paginas-pedir', '35-59/5 6-8 * * *', 'select public.fn_sm_paginas_pedir(5)'), active := true);
select cron.alter_job(cron.schedule('sm-paginas-colher', '38-59/5 6-8 * * *', 'select public.fn_sm_paginas_colher(20)'), active := true);
select cron.alter_job(cron.schedule('xbz-ficha-pdf', '17 1,4,7 * * *', $cmd$
  select net.http_post(
    url := public.get_edge_functions_base_url() || '/functions/v1/xbz-ficha-pdf',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', public.get_edge_function_secret('CRON_SECRET')),
    body := '{}'::jsonb, timeout_milliseconds := 55000)
$cmd$), active := true);
do $$
declare
  j record;
begin
  -- desligadas, nao apagadas
  for j in select jobid from cron.job where jobname in ('sm-url-discover-search', 'sm-url-discover-collect', 'kit-ficha-fetch') and active loop
    perform cron.alter_job(j.jobid, active := false);
  end loop;
end $$;
