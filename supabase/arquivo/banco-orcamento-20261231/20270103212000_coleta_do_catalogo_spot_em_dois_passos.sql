-- A coleta diaria do catalogo SPOT passa a funcionar: um passo envia, outro colhe a resposta.
--
-- Rollback: supabase/rollbacks/20270103212000_rollback.sql
--
-- Causa: a rotina pedia o acesso ao fornecedor e esperava a resposta na mesma transacao. O pg_net so envia quando a
-- transacao termina, entao o pedido nunca saia a tempo: 328 tentativas e nenhuma resposta desde 13/12/2026.
-- E havia um segundo defeito, escondido pelo primeiro: a gravacao recusaria todos os itens e o registro diria 'ok'.
-- Agora e como no estoque SPOT: envio de hora em hora (o catalogo so e baixado se o ultimo tiver mais de 20 horas) e
-- colheita alguns minutos depois. Bronze, prata e ouro usam as mesmas funcoes de antes.
-- Produto ausente do catalogo NAO e desativado: vira pedido em product_deactivation_requests, para uma pessoa decidir.
-- Um pedido por produto; se alguem recusou, a rotina nao pede de novo; se o produto voltar, o pedido aberto e cancelado.
-- Limites: no maximo 3 downloads do catalogo a cada 20 horas, mesmo com o fornecedor em erro (a cota dele e de 22 por
-- dia), e 100 produtos promovidos por vez, com o que mudou em cada um gravado em spot_catalog_collect_log. Reaplicavel.

-- promove um lote e registra o que mudou no cadastro (sem custo: este registro e legivel por qualquer logado)
create or replace function public.fn_spot_catalog_promote_logged(p_run_id uuid, p_limite integer default 100)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_sup uuid := public.fn_resolve_supplier('STRICKER');
  v_antes jsonb;
  v_res jsonb;
  v_mudou jsonb;
begin
  select coalesce(jsonb_object_agg(p.supplier_reference, jsonb_build_object('nome', p.name, 'preco', p.sale_price,
           'ativo', p.is_active, 'categoria', p.category_id, 'descricao', md5(coalesce(p.description, '')))), '{}')
    into v_antes from public.products p where p.supplier_id = v_sup and p.supplier_reference is not null;

  v_res := public.fn_spot_catalog_promote_pending(p_limite);

  select coalesce(jsonb_agg(jsonb_build_object('ref', d.ref, 'campo', d.campo, 'de', d.de, 'para', d.para)), '[]')
    into v_mudou
    from (select p.supplier_reference as ref, n.key as campo, v_antes -> p.supplier_reference -> n.key as de, n.value as para
            from public.products p
            cross join lateral jsonb_each(jsonb_build_object('nome', p.name, 'preco', p.sale_price, 'ativo', p.is_active,
                   'categoria', p.category_id, 'descricao', md5(coalesce(p.description, '')))) n
           where p.supplier_id = v_sup and p.supplier_reference is not null
             and v_antes -> p.supplier_reference -> n.key is distinct from n.value
           order by 1, 2 limit 1000) d;

  if coalesce((v_res ->> 'promovidos')::int, 0) > 0 or coalesce((v_res ->> 'erros')::int, 0) > 0 then
    insert into public.spot_catalog_collect_log (run_id, phase, status, finished_at, items_count, result)
    values (p_run_id, 'promote', 'ok', now(), jsonb_array_length(v_mudou), v_res || jsonb_build_object('mudou', v_mudou));
  end if;
  return v_res;
end;
$$;

create or replace function public.fn_spot_catalog_collect_dispatch(p_force boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, net, vault, pg_temp
as $$
declare
  v_run uuid := gen_random_uuid();
  v_key text;
  v_ultimo timestamptz;
begin
  if not pg_try_advisory_xact_lock(hashtext('fn_spot_catalog_collect')::bigint) then
    return jsonb_build_object('skipped', 'lock_ocupado');
  end if;
  if exists (select 1 from public.spot_catalog_collect_log
              where status = 'pending' and started_at > now() - interval '50 minutes') then
    return jsonb_build_object('skipped', 'coleta_anterior_pendente');
  end if;

  select max(finished_at) into v_ultimo
    from public.spot_catalog_collect_log where phase = 'ingest' and status = 'ok';
  if v_ultimo > now() - interval '20 hours' and not coalesce(p_force, false) then
    return jsonb_build_object('skipped', 'catalogo_fresco', 'ultimo_ok', v_ultimo,
                              'promote', public.fn_spot_catalog_promote_logged(v_run));
  end if;
  if not coalesce(p_force, false) and 3 <= (select count(*) from public.spot_catalog_collect_log
       where phase = 'fetch' and started_at > now() - interval '20 hours') then
    return jsonb_build_object('skipped', 'limite_de_tentativas', 'ultimo_ok', v_ultimo);
  end if;

  v_key := public.fn_get_spot_access_key();
  if coalesce(v_key, '') = '' then
    insert into public.spot_catalog_collect_log (run_id, phase, status, finished_at, error_message)
    values (v_run, 'auth', 'error', now(), 'SPOT_ACCESS_KEY ausente no Vault');
    return jsonb_build_object('run_id', v_run, 'error', 'chave_ausente');
  end if;

  insert into public.spot_catalog_collect_log (run_id, phase, status, net_request_id)
  values (v_run, 'auth', 'pending', net.http_get(
    url := 'https://ws.spotgifts.com.br/api/v1SSL/AuthenticateClient?accessKey=' || v_key,
    timeout_milliseconds := 30000));
  return jsonb_build_object('run_id', v_run, 'dispatched', 'auth');
end;
$$;

-- mesmo nome e assinatura de antes; deixou de mexer em produto
create or replace function public.fn_spot_catalog_deactivate_absent(
  p_run_id uuid, p_items jsonb, p_min_ratio numeric default 0.9)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_sup uuid := public.fn_resolve_supplier('STRICKER');
  v_feed text[];
  v_base int;
  v_pedidos int;
  v_cancelados int;
begin
  if p_run_id is null or jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'fn_spot_catalog_deactivate_absent: p_run_id e p_items (array) sao obrigatorios';
  end if;
  select coalesce(array_agg(distinct btrim(e ->> 'ProdReference')), '{}') into v_feed
    from jsonb_array_elements(p_items) e where nullif(btrim(e ->> 'ProdReference'), '') is not null;
  select count(distinct raw_data ->> 'ProdReference') into v_base
    from public.supplier_products_raw where supplier_id = v_sup and raw_data ->> 'ProdReference' is not null;

  -- catalogo vazio ou truncado nunca gera pedido
  if cardinality(v_feed) = 0 or cardinality(v_feed) < ceil(v_base * p_min_ratio) then
    return jsonb_build_object('skipped', 'feed_truncado', 'feed_refs', cardinality(v_feed), 'base_refs', v_base);
  end if;

  update public.product_deactivation_requests
     set status = 'cancelled', updated_at = now(), notes = concat_ws(' ', notes, 'Voltou ao catálogo da SPOT.')
   where supplier_id = v_sup and status = 'pending' and requested_by_name = 'sistema (coleta SPOT)'
     and supplier_reference = any (v_feed);
  get diagnostics v_cancelados = row_count;

  with pedidos as (
    insert into public.product_deactivation_requests
      (product_id, supplier_id, supplier_reference, product_name, reason, reason_code, requested_by_name, status)
    select p.id, p.supplier_id, p.supplier_reference, p.name,
           'Saiu do catálogo da SPOT na coleta de ' || to_char(now() at time zone 'America/Sao_Paulo', 'DD/MM/YYYY'),
           'discontinued', 'sistema (coleta SPOT)', 'pending'
      from public.products p
     where p.supplier_id = v_sup and coalesce(p.is_active, true) and p.supplier_reference is not null
       and p.supplier_reference <> all (v_feed)
       and not exists (select 1 from public.product_deactivation_requests r
                        where r.product_id = p.id and r.reason_code = 'discontinued'
                          and r.status in ('pending', 'approved', 'rejected'))
    returning supplier_reference
  ), registro as (
    insert into public.spot_catalog_absent_log (run_id, supplier_reference, action)
    select p_run_id, supplier_reference, 'requested' from pedidos
    returning 1
  )
  select count(*) into v_pedidos from registro;
  return jsonb_build_object('pedidos', v_pedidos, 'cancelados', v_cancelados, 'feed_refs', cardinality(v_feed), 'base_refs', v_base);
end;
$$;
comment on function public.fn_spot_catalog_deactivate_absent(uuid, jsonb, numeric) is
  'Produto SPOT que saiu do catalogo vira pedido de desativacao para uma pessoa decidir. Nao desativa nada.';

create or replace function public.fn_spot_catalog_collect_harvest(p_promote integer default 100)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, net, vault, pg_temp
as $$
declare
  r record;
  v_sc int;
  v_body text;
  v_json jsonb;
  v_itens jsonb;
  v_ingest jsonb;
  v_res jsonb := '[]'::jsonb;
begin
  if not pg_try_advisory_xact_lock(hashtext('fn_spot_catalog_collect')::bigint) then
    return jsonb_build_object('skipped', 'lock_ocupado');
  end if;

  for r in select id, run_id, phase, net_request_id from public.spot_catalog_collect_log
            where status = 'pending' and started_at > now() - interval '50 minutes' order by id loop
    select status_code, content into v_sc, v_body from net._http_response where id = r.net_request_id;
    if not found then
      v_res := v_res || jsonb_build_object('fase', r.phase, 'aguardando', true);
      continue;
    end if;
    begin
      v_json := case when v_sc = 200 then v_body::jsonb end;
    exception when others then
      v_json := null;
    end;

    if r.phase = 'auth' and length(coalesce(v_json ->> 'Token', '')) >= 8 then
      update public.spot_catalog_collect_log
         set status = 'ok', finished_at = now(), http_status = v_sc, bytes_received = length(v_body) where id = r.id;
      insert into public.spot_catalog_collect_log (run_id, phase, status, net_request_id)
      values (r.run_id, 'fetch', 'pending', net.http_get(
        url := 'https://ws.spotgifts.com.br/api/v1SSL/OptionalsComplete?token=' || (v_json ->> 'Token') || '&lang=PT',
        timeout_milliseconds := 180000));
      v_res := v_res || jsonb_build_object('fase', 'auth', 'ok', true);
      continue;
    end if;

    v_itens := v_json -> 'OptionalsComplete';
    if r.phase <> 'fetch' or jsonb_typeof(v_itens) is distinct from 'array' or v_itens = '[]'::jsonb
       or coalesce(v_json ->> 'ErrorCode', '0') <> '0' then
      update public.spot_catalog_collect_log
         set status = 'error', finished_at = now(), http_status = v_sc, bytes_received = length(coalesce(v_body, '')),
             error_message = 'resposta invalida: HTTP ' || coalesce(v_sc::text, '?') || ' ErrorCode='
                             || coalesce(v_json ->> 'ErrorCode', '?')
             -- o corpo da autenticacao pode trazer o token: so o do catalogo vai para o registro
             || case when r.phase = 'fetch' then ' ' || left(coalesce(v_body, ''), 200) else '' end
       where id = r.id;
      v_res := v_res || jsonb_build_object('fase', r.phase, 'ok', false);
      continue;
    end if;

    update public.spot_catalog_collect_log
       set status = 'ok', finished_at = now(), http_status = v_sc, bytes_received = length(v_body),
           items_count = jsonb_array_length(v_itens) where id = r.id;
    begin
      -- sem numero de lote: a coluna aponta para a tabela de lotes de importacao, e este ciclo nao abre lote
      v_ingest := public.fn_ingest_bronze_batch('STRICKER', 'products', null, v_itens);
      if (v_ingest ->> 'upserted')::int < 0.9 * jsonb_array_length(v_itens) then
        raise exception 'so % de % itens gravados: %', v_ingest ->> 'upserted', jsonb_array_length(v_itens),
          left(v_ingest ->> 'error_samples', 300);
      end if;
      insert into public.spot_catalog_collect_log (run_id, phase, status, finished_at, items_count, result)
      values (r.run_id, 'ingest', 'ok', now(), jsonb_array_length(v_itens), v_ingest);
    exception when others then
      insert into public.spot_catalog_collect_log (run_id, phase, status, finished_at, error_message)
      values (r.run_id, 'ingest', 'error', now(), left(sqlerrm, 500));
      v_res := v_res || jsonb_build_object('fase', 'ingest', 'ok', false);
      continue;
    end;
    begin
      perform public.fn_spot_catalog_promote_logged(r.run_id, p_promote);
      insert into public.spot_catalog_collect_log (run_id, phase, status, finished_at, result)
      values (r.run_id, 'absent', 'ok', now(), public.fn_spot_catalog_deactivate_absent(r.run_id, v_itens, 0.9));
    exception when others then
      insert into public.spot_catalog_collect_log (run_id, phase, status, finished_at, error_message)
      values (r.run_id, 'promote', 'error', now(), left(sqlerrm, 500));
    end;
    v_res := v_res || jsonb_build_object('fase', 'fetch', 'ok', true, 'itens', jsonb_array_length(v_itens));
  end loop;

  update public.spot_catalog_collect_log
     set status = 'error', finished_at = now(), error_message = 'sem resposta do fornecedor em 50 minutos'
   where status = 'pending' and started_at <= now() - interval '50 minutes';
  return jsonb_build_object('passos', v_res);
end;
$$;

-- o nome antigo continua existindo e so dispara o envio
create or replace function public.fn_spot_catalog_collect_sync(p_force boolean default false, p_promote integer default 400)
returns jsonb
language sql
security definer
set search_path = pg_catalog, public, pg_temp
as $$ select public.fn_spot_catalog_collect_dispatch(p_force) $$;
comment on function public.fn_spot_catalog_collect_sync(boolean, integer) is
  'Dispara a coleta do catalogo SPOT. A resposta e processada por fn_spot_catalog_collect_harvest.';

do $$
declare
  v_f text;
begin
  foreach v_f in array array['fn_spot_catalog_promote_logged(uuid, integer)', 'fn_spot_catalog_collect_dispatch(boolean)', 'fn_spot_catalog_collect_harvest(integer)',
                             'fn_spot_catalog_deactivate_absent(uuid, jsonb, numeric)',
                             'fn_spot_catalog_collect_sync(boolean, integer)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', v_f);
    execute format('grant execute on function public.%s to service_role', v_f);
  end loop;
  perform cron.unschedule(jobid) from cron.job
    where jobname in ('spot-catalog-daily-sync', 'spot-catalog-dispatch', 'spot-catalog-harvest');
  perform cron.schedule('spot-catalog-dispatch', '15 * * * *',
    $c$SELECT public.fn_cron_safe_run(311214::bigint, 'SELECT public.fn_spot_catalog_collect_dispatch();', 600000, 'spot-catalog-dispatch');$c$);
  perform cron.schedule('spot-catalog-harvest', '18,23,33,48 * * * *',
    $c$SELECT public.fn_cron_safe_run(311215::bigint, 'SELECT public.fn_spot_catalog_collect_harvest();', 900000, 'spot-catalog-harvest');$c$);
end $$;
