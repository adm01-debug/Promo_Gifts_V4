-- Cotacao de item fora do catalogo: o pedido sai para o Supply, a resposta entra e o Champions e avisado.
--
-- Rollback: supabase/rollbacks/20270103227000_rollback.sql
--
-- 1) sourced_item_requests aberta ou cancelada vira cotacao.solicitada / cotacao.cancelada v1 no barramento (eventos_publicar).
-- 2) cotacao.respondida v1, recebida e assinada pela eventos-inbox, vira custo de Compras. Falhou: a linha nao entra, a porta
--    responde erro e o Supply tenta de novo.
-- 3) Cliente ja aprovou e o custo foi confirmado sem mudar o preco: o item entra em quote_item_confirmations, e a funcao
--    champions-confirmar-itens avisa o Champions, que so entao forma o pedido. Tenta de novo ate dar certo.
-- 4) Compras abre a foto do pedido pela funcao cotacao-foto, com endereco que vale 2 minutos.
-- Contratos: Supply 20270112090000 e INTEGRACAO/GIFTS-CHAMPIONS-ITEM-SEM-VALOR-E-QUEM-GRAVA.md.
-- Nada acontece com o item fora do catalogo desligado, e nada sai sem o destino "supply" cadastrado e ativo (o aviso fica guardado
-- para republicar). Depende de 20270103223000. Nada e apagado. Reaplicavel.

do $$
begin
  if to_regprocedure('public.fn_item_fora_abrir_cotacao(uuid, jsonb, uuid)') is null then
    raise exception 'aplique antes a 20270103223000';
  end if;
end $$;

-- o que o Champions ainda precisa saber -----------------------------------------------------------------------------
create table if not exists public.quote_item_confirmations (
  quote_item_id uuid primary key,
  quote_id      uuid not null,
  confirmed_at  timestamptz not null default now(),
  sent_at       timestamptz,
  attempts      integer not null default 0,
  last_error    text,
  next_try_at   timestamptz not null default now()
);
comment on table public.quote_item_confirmations is
  'Item de orcamento aprovado cujo valor foi confirmado: fila do aviso confirm_quote_items ao Champions. sent_at = o Champions aceitou.';
create index if not exists quote_item_confirmations_fila_idx on public.quote_item_confirmations (next_try_at) where sent_at is null;
alter table public.quote_item_confirmations enable row level security;
revoke all on public.quote_item_confirmations from public, anon, authenticated, service_role;
grant select on public.quote_item_confirmations to authenticated, service_role;
drop policy if exists quote_item_confirmations_ler on public.quote_item_confirmations;
create policy quote_item_confirmations_ler on public.quote_item_confirmations for select to authenticated
  using (public.is_supervisor_or_above((select auth.uid())));

create or replace function public.fn_confirmacao_na_fila(p_quote_item_id uuid)
returns void
language sql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  insert into quote_item_confirmations (quote_item_id, quote_id)
  select i.id, i.quote_id from quote_items i where i.id = p_quote_item_id
  on conflict (quote_item_id) do nothing;
$$;
revoke all on function public.fn_confirmacao_na_fila(uuid) from public, anon, authenticated;

create or replace function public.fn_confirmacoes_a_enviar(p_limite integer default 20)
returns table (quote_id uuid, itens uuid[], event_at timestamptz, faltam integer)
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  -- faltam: itens do orcamento que o Gifts ainda nao confirmou. Se o Champions disser que faltam mais, ele nao reconheceu algum
  select c.quote_id, array_agg(c.quote_item_id order by c.quote_item_id), max(c.confirmed_at),
         (select count(*)::integer from quote_items i
           where i.quote_id = c.quote_id and i.sourced_item_id is not null and fn_item_fora_confirmacao(i.id) is distinct from 'confirmado')
    from quote_item_confirmations c
   where c.sent_at is null and c.next_try_at <= now()
   group by c.quote_id
   order by max(c.confirmed_at)
   limit greatest(1, least(p_limite, 100));
$$;
revoke all on function public.fn_confirmacoes_a_enviar(integer) from public, anon, authenticated;
grant execute on function public.fn_confirmacoes_a_enviar(integer) to service_role;

create or replace function public.fn_confirmacao_registrar(p_quote_id uuid, p_itens uuid[], p_erro text default null)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_tentativas integer;
begin
  update quote_item_confirmations
     set sent_at = case when p_erro is null then now() end, last_error = left(p_erro, 500), attempts = attempts + 1,
         -- 5 min, 10, 20... ate 6 horas
         next_try_at = now() + least(5 * power(2, least(attempts, 7)), 360) * interval '1 minute'
   where quote_id = p_quote_id and quote_item_id = any (p_itens) and sent_at is null;
  select max(attempts) into v_tentativas from quote_item_confirmations
   where quote_id = p_quote_id and quote_item_id = any (p_itens) and sent_at is null;
  if v_tentativas >= 5 then
    insert into workspace_notifications (user_id, title, message, type, category, action_url, metadata, idempotency_key)
    select distinct u.user_id, 'Pedido parado: o Champions não recebeu a confirmação',
           format('O orçamento %s foi aprovado e Compras confirmou o custo, mas o aviso ao Champions falhou %s vezes. O sistema continua tentando.',
                  coalesce(q.quote_number, ''), v_tentativas),
           'error', 'integrations', '/orcamentos/' || q.id, jsonb_build_object('quote_id', q.id),
           'confirmacao_parada:' || u.user_id || ':' || q.id
      from quotes q, user_roles u join profiles p on p.user_id = u.user_id and coalesce(p.is_active, true)
     where q.id = p_quote_id and u.role in ('supervisor'::app_role, 'admin'::app_role)
    on conflict (idempotency_key) do nothing;
  end if;
end;
$$;
revoke all on function public.fn_confirmacao_registrar(uuid, uuid[], text) from public, anon, authenticated;
grant execute on function public.fn_confirmacao_registrar(uuid, uuid[], text) to service_role;

-- ida: pedido e cancelamento ----------------------------------------------------------------------------------------
create or replace function public.fn_cotacao_publicar()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_chave text := 'cotacao:' || new.quote_id || ':' || new.quote_item_id || ':r' || new.revision;
  v_ids jsonb := jsonb_build_object('gifts_orcamento_id', new.quote_id, 'gifts_item_id', new.quote_item_id, 'correlacao_id', new.quote_id);
  v_q record;
  v_dp text;
begin
  if tg_op = 'UPDATE' then
    -- revisao nova o Supply troca sozinho; so o fim do pedido precisa de aviso
    if new.reason in ('item_removido', 'orcamento_perdido', 'orcamento_vencido') then
      perform eventos_publicar('cotacao.cancelada', 'gifts', jsonb_build_object('revisao', new.revision, 'motivo', new.reason), v_ids, v_chave, 1);
    end if;
    return null;
  end if;

  select q.quote_number, coalesce(q.seller_id, q.created_by) as vendedor into v_q from quotes q where q.id = new.quote_id;
  select coalesce(a.dp_colaborador_id, a.colaborador_id)::text into v_dp
    from acesso_usuario a where v_q.vendedor in (a.auth_user_id, a.user_id) and a.ativo is not false limit 1;
  if v_dp is null then
    -- O Supply recusa pedido sem o vendedor. Quem pediu na tela fica sabendo na hora; no automatico (requested_by nulo), a
    -- gestao, e a aprovacao do cliente segue.
    if new.requested_by is not null then
      raise exception 'O acesso do vendedor ainda não está ligado ao Departamento Pessoal. Peça ao administrador.'
        using errcode = '23514', hint = 'item_fora_vendedor_sem_dp';
    end if;
    insert into workspace_notifications (user_id, title, message, type, category, action_url, metadata, idempotency_key)
    select distinct u.user_id, 'Cotação não saiu: vendedor sem ligação ao Departamento Pessoal',
           format('O orçamento %s precisa que Compras confirme "%s", mas o acesso do vendedor não está ligado ao Departamento Pessoal.',
                  coalesce(v_q.quote_number, ''), new.description),
           'error', 'integrations', '/orcamentos/' || new.quote_id, jsonb_build_object('quote_id', new.quote_id), v_chave || ':sem_dp:' || u.user_id
      from user_roles u join profiles p on p.user_id = u.user_id and coalesce(p.is_active, true)
     where u.role = 'admin'::app_role
    on conflict (idempotency_key) do nothing;
    return null;
  end if;

  -- Sem cliente, sem preco de venda e sem o custo que o vendedor digitou.
  perform eventos_publicar('cotacao.solicitada', 'gifts',
    jsonb_strip_nulls(jsonb_build_object(
      'revisao', new.revision, 'orcamento_numero', coalesce(v_q.quote_number, new.quote_id::text), 'descricao', new.description,
      'quantidade', new.quantity, 'responder_ate', new.respond_by, 'observacao', new.note,
      'foto_ref', (select o.id from storage.objects o where o.bucket_id = 'cotacoes-de-item' and o.name = new.photo_path),
      'gravacao', (select jsonb_build_object('tecnica', string_agg(distinct g ->> 'tecnica', ' + '), 'local', string_agg(distinct g ->> 'local', ' + '),
                                             'cores', nullif(max((g ->> 'cores')::integer), 0))
                     from jsonb_array_elements(new.engraving) g having count(*) > 0))),
    v_ids || jsonb_strip_nulls(jsonb_build_object('dp_colaborador_id', v_dp, 'singu_fornecedor_id', new.crm_supplier_id)), v_chave, 1);
  return null;
end;
$$;
revoke all on function public.fn_cotacao_publicar() from public, anon, authenticated;
drop trigger if exists trg_cotacao_pedida on public.sourced_item_requests;
create trigger trg_cotacao_pedida after insert on public.sourced_item_requests
  for each row execute function public.fn_cotacao_publicar();
drop trigger if exists trg_cotacao_cancelada on public.sourced_item_requests;
create trigger trg_cotacao_cancelada after update of status on public.sourced_item_requests
  for each row when (new.status = 'cancelada' and old.status = 'aberta') execute function public.fn_cotacao_publicar();

-- a foto que o vendedor anexou, so para quem informa o pedido certo (funcao cotacao-foto)
create or replace function public.fn_cotacao_foto(p_quote_item_id uuid, p_revisao integer, p_foto uuid)
returns text
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select o.name
    from sourced_item_requests s join storage.objects o on o.bucket_id = 'cotacoes-de-item' and o.name = s.photo_path
   where s.quote_item_id = p_quote_item_id and s.revision = p_revisao and o.id = p_foto;
$$;
revoke all on function public.fn_cotacao_foto(uuid, integer, uuid) from public, anon, authenticated;
grant execute on function public.fn_cotacao_foto(uuid, integer, uuid) to service_role;

-- volta: resposta de Compras ----------------------------------------------------------------------------------------
create or replace function public.fn_cotacao_respondida()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_ret jsonb;
begin
  -- a mesma entrega de novo: a linha ja existe e o insert vai ignorar
  if exists (select 1 from evento_inbox where evento_id = new.evento_id) then return new; end if;
  if new.origem is distinct from 'supply' then
    raise exception 'origem_invalida: so o Supply responde cotacao' using errcode = '42501';
  end if;
  -- os ids do envelope valem mais que qualquer copia dentro dos dados
  v_ret := fn_item_fora_responder_cotacao(coalesce(new.dados, '{}') || coalesce(new.ids, '{}'));
  if (v_ret ->> 'avisar_champions')::boolean then
    perform fn_confirmacao_na_fila((new.ids ->> 'gifts_item_id')::uuid);
  end if;
  new.processado_em := now();
  return new;
end;
$$;
revoke all on function public.fn_cotacao_respondida() from public, anon, authenticated;
drop trigger if exists trg_cotacao_respondida on public.evento_inbox;
create trigger trg_cotacao_respondida before insert on public.evento_inbox
  for each row when (new.tipo = 'cotacao.respondida') execute function public.fn_cotacao_respondida();

-- aprovacao do cliente: o que ja esta confirmado vai ao Champions, o que falta vai a Compras, o que mudou de preco vai ao vendedor
create or replace function public.fn_item_fora_fecha_cotacao()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  r record;
  v_refazer text[] := '{}';
begin
  if tg_table_name = 'quote_items' then
    update sourced_item_requests set status = 'cancelada', reason = 'item_removido', closed_at = now()
     where quote_item_id = old.id and status = 'aberta';
  elsif new.status is distinct from old.status and new.status in ('rejected', 'expired', 'cancelled') then
    update sourced_item_requests set status = 'cancelada', closed_at = now(),
           reason = case when new.status = 'expired' then 'orcamento_vencido' else 'orcamento_perdido' end
     where quote_id = new.id and status = 'aberta';
  elsif new.status = 'approved' and old.status is distinct from 'approved' then
    for r in
      select i.id, i.product_name, c.crm_supplier_id, c.supplier_name, fn_item_fora_confirmacao(i.id) as situacao,
             exists (select 1 from sourced_item_requests s where s.quote_item_id = i.id and s.status = 'aberta') as aberta,
             -- Compras ja respondeu e o vendedor nao atualizou o valor
             exists (select 1 from sourced_item_costs n
                      where n.item_id = i.sourced_item_id and n.source = 'compras' and i.quantity::bigint * 2 >= n.quantity
                        and coalesce(n.valid_until, n.informed_at::date) >= current_date) as respondida
        from quote_items i left join sourced_item_costs c on c.id = i.sourced_cost_id
       where i.quote_id = new.id and i.sourced_item_id is not null
       order by i.sort_order, i.id
    loop
      if r.situacao = 'confirmado' then
        perform fn_confirmacao_na_fila(r.id);
      elsif r.situacao = 'custo_subiu' or (r.situacao = 'falta_custo' and r.respondida) then
        v_refazer := v_refazer || r.product_name;
      elsif not r.aberta then
        perform fn_item_fora_abrir_cotacao(r.id, jsonb_build_object('note', 'O cliente aprovou. Confirme o custo para o pedido sair.',
                  'crm_supplier_id', r.crm_supplier_id, 'supplier_name', r.supplier_name), null);
      end if;
    end loop;
    if cardinality(v_refazer) > 0 and coalesce(new.seller_id, new.created_by) is not null then
      insert into workspace_notifications (user_id, title, message, type, category, action_url, metadata)
      values (coalesce(new.seller_id, new.created_by), 'O valor mudou: falta o cliente',
              format('O cliente aprovou o orçamento %s, mas o valor de "%s" mudou depois do envio. Atualize em uma nova versão e envie ao cliente.',
                     coalesce(new.quote_number, ''), array_to_string(v_refazer, '", "')),
              'warning', 'quotes', '/orcamentos/' || new.id, jsonb_build_object('quote_id', new.id));
    end if;
  end if;
  return null;
end;
$$;
revoke all on function public.fn_item_fora_fecha_cotacao() from public, anon, authenticated;

-- so chama a funcao quando ha o que enviar
select cron.alter_job(cron.schedule('champions-confirmar-itens', '*/5 * * * *', $cmd$
  select net.http_post(
    url := public.get_edge_functions_base_url() || '/functions/v1/champions-confirmar-itens',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', public.get_edge_function_secret('CRON_SECRET')),
    body := '{}'::jsonb, timeout_milliseconds := 55000)
   where exists (select 1 from public.quote_item_confirmations where sent_at is null and next_try_at <= now())
$cmd$), active := true);
