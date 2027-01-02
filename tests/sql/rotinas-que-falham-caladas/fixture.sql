-- Minimo de banco que a migration 20270107120000 depende (nao e o schema real: so o que ela toca).
create schema if not exists auth;
do $do$ begin
  if not has_schema_privilege(current_user, 'auth', 'CREATE') then begin
    execute format('create function auth.pg_temp_stub()');
  exception when insufficient_privilege then null; end; end if;
  execute $q$create or replace function auth.role() returns text language sql stable as $x$ select nullif(current_setting('request.jwt.claim.role', true), '') $x$ $q$;
  execute $q$create or replace function auth.uid() returns uuid language sql stable as $x$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $x$ $q$;
exception when insufficient_privilege then null;
end $do$;
grant usage on schema public to anon, authenticated, service_role;

-- cron minimo (fake) so quando ainda nao ha pg_cron (fase B); na fase A o pg_cron real e criado antes do fixture.
do $cron$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    create schema if not exists cron;
    execute 'revoke create on schema cron from public';
    create table if not exists cron.job (
      jobid bigserial primary key, jobname text, schedule text not null, command text not null default 'select 1',
      active boolean not null default true, database text default current_database(), username text default current_user);
    create table if not exists cron.job_run_details (
      jobid bigint, runid bigserial primary key, status text, return_message text, start_time timestamptz, end_time timestamptz);
    create or replace function cron.schedule(p_jobname text, p_schedule text, p_command text)
    returns bigint language sql as $$ insert into cron.job (jobname, schedule, command) values (p_jobname, p_schedule, p_command) returning jobid $$;
    create or replace function cron.unschedule(p_jobid bigint) returns boolean language sql as $$ delete from cron.job where jobid = p_jobid returning true $$;
  end if;
end
$cron$;
-- privilégios de uso do schema cron (cron real ja concede a PUBLIC; fake concedia so a postgres/service_role)
do $gp$ begin
  if not has_schema_privilege('authenticated', 'cron', 'USAGE') then
    grant usage on schema cron to anon, authenticated, postgres, service_role;
  end if;
end $gp$;

create table public.profiles (user_id uuid primary key, is_active boolean default true);
create table public.user_roles (user_id uuid, role text, primary key (user_id, role));
create table public.workspace_notifications (
  id uuid primary key default gen_random_uuid(), user_id uuid, title text, message text, type text, category text,
  is_read boolean default false, action_url text, metadata jsonb, created_at timestamptz default now(),
  idempotency_key text unique, dispatched_at timestamptz, dispatch_claim_expires_at timestamptz);
grant select on public.workspace_notifications to authenticated;
grant all on public.workspace_notifications to service_role;

insert into public.profiles values
  ('00000000-0000-0000-0000-0000000000d1', true),   -- dev ativo
  ('00000000-0000-0000-0000-0000000000d2', true),   -- admin ativo
  ('00000000-0000-0000-0000-0000000000d3', false),  -- admin inativo
  ('00000000-0000-0000-0000-0000000000d4', true);   -- vendedor comum
insert into public.user_roles values
  ('00000000-0000-0000-0000-0000000000d1', 'dev'),
  ('00000000-0000-0000-0000-0000000000d2', 'admin'),
  ('00000000-0000-0000-0000-0000000000d3', 'admin'),
  ('00000000-0000-0000-0000-0000000000d4', 'vendedor');

-- funcoes reais da main (corpo exato de producao) para a migration alterar
create table public.ip_access_control (
  id uuid primary key default gen_random_uuid(), ip_address inet, list_type text, reason text, expires_at timestamptz, created_by uuid,
  unique (ip_address, list_type));
create function public.auto_block_extreme_offenders()
returns void language plpgsql security definer set search_path = public as $fn$
DECLARE
  _row record;
  _expires timestamptz := now() + interval '1 hour';
  _system_uid uuid;
BEGIN
  SELECT id INTO _system_uid FROM public.profiles WHERE user_id IS NOT NULL LIMIT 1;
  FOR _row IN SELECT '203.0.113.7'::inet AS ip_address, 'block'::text AS list_type, 99 AS cnt LOOP
    INSERT INTO public.ip_access_control (
      ip_address, list_type, reason, expires_at, created_by
    ) VALUES (
      _row.ip_address,
      'block',
      format('Auto-bloqueio: %s ofensas em 1h', _row.cnt),
      _expires,
      _system_uid
    );
  END LOOP;
END;
$fn$;

create table public.products (
  id uuid primary key default gen_random_uuid(), is_active boolean default true, is_deleted boolean default false,
  price_updated_at timestamptz, price_verified_at timestamptz);
create table public.supplier_products_raw (supplier_id uuid, supplier_sku text, product_id uuid, updated_at timestamptz);
create table public.product_variants (id uuid primary key default gen_random_uuid(), product_id uuid, supplier_sku text);
create function public.fn_confirmar_preco_pela_api(p_limite integer DEFAULT 1500)
returns jsonb language plpgsql security definer set search_path = public as $fn$
DECLARE
  v_n int := 0;
BEGIN
  WITH l AS (
    SELECT r.product_id AS pid, max(r.updated_at) AS u
      FROM public.supplier_products_raw r
     WHERE r.product_id IS NOT NULL AND r.updated_at > now() - interval '3 days'
     GROUP BY 1
    UNION ALL
    SELECT v.product_id, max(r.updated_at)
      FROM public.supplier_products_raw r
      JOIN public.product_variants v ON v.supplier_sku = r.supplier_sku
      JOIN public.products p ON p.id = v.product_id AND p.supplier_id = r.supplier_id
     WHERE r.updated_at > now() - interval '3 days'
     GROUP BY 1
  ), u AS (
    SELECT pid, least(max(u), now()) AS u FROM l GROUP BY 1
  ), alvo AS (
    SELECT p.id, u.u
      FROM public.products p
      JOIN u ON u.pid = p.id
     WHERE p.is_active AND p.is_deleted IS NOT TRUE
       AND (p.price_updated_at IS NULL OR u.u > p.price_updated_at + interval '20 hours')
     ORDER BY p.price_updated_at NULLS FIRST
     LIMIT greatest(p_limite, 0)
  )
  UPDATE public.products p
     SET price_updated_at  = a.u,
         price_verified_at = greatest(COALESCE(p.price_verified_at, a.u), a.u)
    FROM alvo a
   WHERE p.id = a.id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN jsonb_build_object('confirmados', v_n, 'ts', now());
END;
$fn$;

-- textos de estoque (base de producao: falam em chegada; a migration troca por mudanca de saldo)
create function public.fn_alerta_estoque_fornecedor_parado(p_horas numeric DEFAULT 24)
returns void language plpgsql as $fn$
DECLARE
  v_nome text := 'XA'::text;
  v_quando text := '01/01/2027';
  v_atraso_h int := 30;
BEGIN
  RAISE NOTICE '%', CASE WHEN v_atraso_h IS NULL
    THEN 'Nenhum estoque da ' || v_nome || ' chegou até agora.'
    ELSE 'O último estoque da ' || v_nome || ' chegou em ' || v_quando || ' (há ' || v_atraso_h::text || ' h).' END;
  RAISE NOTICE 'costuma chegar uma vez por dia';
  RAISE LOG 'estoque da % sem chegar desde %', v_nome, v_quando;
  RAISE WARNING 'O estoque da % voltou a chegar (último em %)', v_nome, v_quando;
END;
$fn$;
create function public.fn_alerta_estoque_spot_parado(p_horas numeric DEFAULT 24)
returns void language plpgsql as $fn$
DECLARE
  v_quando text := '01/01/2027';
  v_atraso_h int := 30;
BEGIN
  RAISE NOTICE '%', CASE WHEN v_atraso_h IS NULL
    THEN 'Nenhum estoque da SPOT chegou ate agora.'
    ELSE 'O ultimo estoque da SPOT chegou em ' || v_quando || ' (ha ' || v_atraso_h::text || ' h).' END;
  RAISE LOG 'estoque da SPOT sem chegar desde %', v_quando;
  RAISE WARNING 'O estoque da SPOT voltou a chegar (ultimo em %)', v_quando;
END;
$fn$;