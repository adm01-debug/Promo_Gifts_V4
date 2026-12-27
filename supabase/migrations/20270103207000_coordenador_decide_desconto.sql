-- Coordenador comercial: decide pedido de desconto, abre esses orcamentos e troca o vendedor deles. Nada alem disso.
--
-- Rollback: supabase/rollbacks/20270103207000_rollback.sql
--
-- Le (so le) o orcamento da empresa dele que tem pedido de desconto, com itens, gravacoes, versoes, historico e linha do tempo.
-- Nao decide pedido de orcamento em que ele e vendedor, autor ou responsavel, nao passa esse orcamento a outro nem
-- toma orcamento para si (o limite de desconto segue o vendedor), e nao edita orcamento dos outros.
-- No aviso de margem ve apenas se a venda fica abaixo de 2x o custo, sem os numeros, e so enquanto o pedido esta aberto.
-- Supervisor ou acima, custo, regras comerciais e demais telas: sem mudanca (is_coord_or_above continua igual).
-- Depende de 20270103100100 (quote_margin_alert) e 20270103203000 (fn_quotes_seller_guard). Reaplicavel.

do $$
begin
  if to_regprocedure('public.quote_margin_alert(uuid)') is null
     or to_regprocedure('public.fn_quotes_seller_guard()') is null then
    raise exception 'aplique antes a 20270103100100 e a 20270103203000';
  end if;
end $$;

create or replace function public.is_gestao_comercial()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select coalesce(public.is_supervisor_or_above(auth.uid())
      or public.has_role(auth.uid(), 'coordenador'::public.app_role), false);
$$;
comment on function public.is_gestao_comercial() is
  'Quem esta logado decide desconto e troca vendedor? Supervisor ou acima, ou coordenador.';

create or replace function public.coordenador_ve_orcamento(p_quote_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select coalesce(public.has_role(auth.uid(), 'coordenador'::public.app_role), false)
     and exists (select 1
                   from public.quotes q
                   join public.discount_approval_requests r on r.quote_id = q.id
                  where q.id = p_quote_id and public.user_is_org_member(q.organization_id)
                    and r.seller_id is distinct from auth.uid());
$$;
comment on function public.coordenador_ve_orcamento(uuid) is
  'Coordenador logado, orcamento da empresa dele e com pedido de desconto feito por outra pessoa?';

create or replace function public.quote_trocar_vendedor(p_quote_id uuid, p_vendedor uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_quote public.quotes%rowtype;
begin
  select * into v_quote from public.quotes where id = p_quote_id for update;
  if not found or auth.uid() is null or not public.user_is_org_member(v_quote.organization_id)
     or not (public.is_supervisor_or_above(auth.uid()) or public.coordenador_ve_orcamento(p_quote_id)) then
    raise exception 'Orçamento não encontrado ou fora do seu acesso.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.user_organizations o
                   join public.profiles p on p.user_id = o.user_id and p.is_active
                  where o.user_id = p_vendedor and o.organization_id = v_quote.organization_id) then
    raise exception 'O novo vendedor não é da empresa deste orçamento ou está desativado.' using errcode = '23514';
  end if;
  if v_quote.seller_id = p_vendedor then
    return;
  end if;

  update public.quotes set seller_id = p_vendedor where id = p_quote_id;
  insert into public.quote_history (quote_id, user_id, action, description, field_changed, old_value, new_value)
  values (p_quote_id, auth.uid(), 'seller_changed', 'Vendedor do orçamento trocado pela gestão', 'seller_id',
          coalesce((select full_name from public.profiles where user_id = v_quote.seller_id), v_quote.seller_id::text),
          coalesce((select full_name from public.profiles where user_id = p_vendedor), p_vendedor::text));
end;
$$;

-- Nomes para a fila e para a troca. Sem e-mail nem telefone: o coordenador nao le a tabela de perfis.
create or replace function public.quote_vendedores()
returns table (user_id uuid, nome text, ativo boolean)
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select p.user_id, p.full_name, coalesce(p.is_active, false)
    from public.profiles p
   where public.is_gestao_comercial()
     and exists (select 1 from public.user_organizations o
                  where o.user_id = p.user_id and public.user_is_org_member(o.organization_id))
   order by p.full_name;
$$;
comment on function public.quote_vendedores() is
  'Nome de quem e da empresa de quem esta logado, para a gestao comercial. Vazio para os demais.';

revoke all on function public.is_gestao_comercial() from public, anon;
revoke all on function public.quote_vendedores() from public, anon;
grant execute on function public.quote_vendedores() to authenticated, service_role;
revoke all on function public.coordenador_ve_orcamento(uuid) from public, anon;
revoke all on function public.quote_trocar_vendedor(uuid, uuid) from public, anon;
grant execute on function public.is_gestao_comercial() to authenticated, service_role;
grant execute on function public.coordenador_ve_orcamento(uuid) to authenticated, service_role;
grant execute on function public.quote_trocar_vendedor(uuid, uuid) to authenticated, service_role;

-- a linha do tempo registra que quem decidiu foi o coordenador (antes: 'admin')
alter table public.discount_approval_audit drop constraint if exists discount_approval_audit_actor_role_check;
alter table public.discount_approval_audit add constraint discount_approval_audit_actor_role_check
  check (actor_role = any (array['seller'::text, 'admin'::text, 'supervisor'::text, 'coordenador'::text, 'system'::text]));

CREATE OR REPLACE FUNCTION public.respond_discount_approval_transactional(_request_id uuid, _approved boolean, _admin_notes text DEFAULT NULL::text, _expected_version integer DEFAULT NULL::integer)
 RETURNS discount_approval_requests
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  _uid uuid := auth.uid();
  _quote_id uuid;
  _q public.quotes;
  _request public.discount_approval_requests;
  _decision text := CASE WHEN _approved THEN 'approved' ELSE 'rejected' END;
  _snapshot text;
BEGIN
  IF _uid IS NULL OR NOT public.is_gestao_comercial() THEN
    RAISE EXCEPTION 'Apenas coordenador ou superior pode decidir aprovação.'
      USING ERRCODE = '42501';
  END IF;

  -- L632: decidir sem a versão lida é duplo clique/duas abas sem cerca — o
  -- segundo gestor gravava decisão sobre decisão. Sem versão, não decide.
  -- (O DEFAULT na assinatura fica só para não trocar a assinatura nominal:
  -- qualquer chamada sem versão é recusada aqui, com 40001.)
  IF _expected_version IS NULL THEN
    RAISE EXCEPTION 'Versão esperada obrigatória: recarregue a solicitação antes de decidir.'
      USING ERRCODE = '40001';
  END IF;

  SELECT quote_id INTO _quote_id
  FROM public.discount_approval_requests WHERE id = _request_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Solicitação não encontrada.' USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO _q FROM public.quotes WHERE id = _quote_id FOR UPDATE;
  SELECT * INTO _request
  FROM public.discount_approval_requests WHERE id = _request_id FOR UPDATE;

  -- O coordenador decide o pedido dos outros, da empresa dele. Quem vende ou edita o orcamento nao decide.
  IF NOT public.is_supervisor_or_above(_uid) THEN
    IF _uid IN (_q.seller_id, _q.created_by, _q.assigned_to, _request.seller_id) THEN
      RAISE EXCEPTION 'Este orçamento é seu: outra pessoa da gestão precisa decidir.' USING ERRCODE = '42501';
    END IF;
    IF NOT public.coordenador_ve_orcamento(_quote_id) THEN
      RAISE EXCEPTION 'Solicitação não encontrada.' USING ERRCODE = 'P0002';
    END IF;
  END IF;

  IF _request.quote_id IS DISTINCT FROM _quote_id THEN
    RAISE EXCEPTION 'Solicitação mudou durante a decisão.' USING ERRCODE = '40001';
  END IF;

  -- Replay idempotente ANTES da checagem de versão: a decisão gravada bumpa
  -- version, então um retry idêntico (resposta perdida) chegaria com a versão
  -- obsoleta e falharia 40001 sem nunca chegar aqui. Replay idêntico (mesmo
  -- status-alvo, mesmo autor, mesmas notas) devolve a decisão já gravada —
  -- MAS só se a versão atual for a que a própria decisão produziu
  -- (esperada+1): alterações posteriores à decisão (ex.: validade editada)
  -- também bumpam version, e aí o retry não pode mais fingir sucesso.
  -- A versão é obrigatória (guarda acima), então o replay sempre compara.
  IF _request.status = _decision
     AND _request.admin_id IS NOT DISTINCT FROM _uid
     AND _request.admin_notes IS NOT DISTINCT FROM NULLIF(btrim(_admin_notes), '') THEN
    IF _request.version > _expected_version + 1 THEN
      RAISE EXCEPTION 'Solicitação mudou após a decisão (versão esperada %, atual %). Recarregue e decida de novo.',
        _expected_version, _request.version
        USING ERRCODE = '40001';
    END IF;
    RETURN _request;
  END IF;
  -- Mesma decisão com autor/notas divergentes é conflito real: o segundo
  -- gestor precisa saber que a decisão dele NÃO foi gravada.
  IF _request.status = _decision THEN
    RAISE EXCEPTION 'Decisão concorrente divergente: solicitação já está % decidida por outro gestor ou com notas diferentes.',
      _request.status
      USING ERRCODE = '40001';
  END IF;
  IF _request.status <> 'pending' THEN
    RAISE EXCEPTION 'Decisão terminal conflitante: solicitação já está %.', _request.status
      USING ERRCODE = '23514';
  END IF;

  -- Optimistic locking: a versão lida junto com a linha tem que bater com a
  -- observada; qualquer escrita concorrente entre leitura e decisão vira 40001.
  IF _request.version IS DISTINCT FROM _expected_version THEN
    RAISE EXCEPTION 'Solicitação mudou desde a leitura (versão esperada %, atual %). Recarregue e decida de novo.',
      _expected_version, _request.version
      USING ERRCODE = '40001';
  END IF;

  _snapshot := public.compute_quote_snapshot_hash(_quote_id);
  IF _request.quote_snapshot_hash IS DISTINCT FROM _snapshot
     OR _request.requested_discount_percent < COALESCE(_q.real_discount_percent, 0) THEN
    RAISE EXCEPTION 'Snapshot ou percentual mudou; solicite nova aprovação.'
      USING ERRCODE = '23514';
  END IF;

  UPDATE public.discount_approval_requests
  SET status = _decision,
      admin_id = _uid,
      admin_notes = NULLIF(btrim(_admin_notes), ''),
      responded_at = clock_timestamp(),
      valid_until = CASE WHEN _approved THEN clock_timestamp() + interval '30 days' ELSE NULL END
  WHERE id = _request_id
  RETURNING * INTO _request;

  IF NOT _approved THEN
    PERFORM set_config('app.discount_approval_request_id', _request_id::text, true);
  END IF;

  UPDATE public.quotes
  SET status = CASE WHEN _approved THEN 'pending' ELSE 'draft' END
  WHERE id = _quote_id;

  INSERT INTO public.quote_history (
    quote_id, user_id, action, description, field_changed,
    old_value, new_value, metadata
  ) VALUES (
    _quote_id, _uid,
    CASE WHEN _approved THEN 'discount_approved' ELSE 'discount_rejected' END,
    format('Desconto de %s%% %s pelo gestor',
      _request.requested_discount_percent,
      CASE WHEN _approved THEN 'aprovado' ELSE 'rejeitado' END),
    'discount', _request.max_allowed_percent::text || '%',
    _request.requested_discount_percent::text || '%',
    jsonb_build_object(
      'request_id', _request_id,
      'admin_notes', NULLIF(btrim(_admin_notes), ''),
      'status', _decision
    )
  );

  RETURN _request;
END;
$function$;

CREATE OR REPLACE FUNCTION public.quote_margin_alert(p_quote_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
declare
  v_quote     public.quotes%rowtype;
  v_gestao    boolean;
  v_venda     numeric;
  v_custo     numeric;
  v_itens     integer;
  v_sem_custo integer;
begin
  v_gestao := auth.uid() is not null and public.is_coord_or_above(auth.uid());
  if not (v_gestao or public.coordenador_ve_orcamento(p_quote_id)) then
    raise exception 'Apenas a gestão comercial vê a margem.' using errcode = '42501';
  end if;

  select * into v_quote from public.quotes where id = p_quote_id;
  if not found or not public.user_is_org_member(v_quote.organization_id) then
    raise exception 'orcamento_nao_encontrado' using errcode = '42501';
  end if;
  -- coordenador: so o pedido aberto que ele pode decidir
  if not v_gestao and (coalesce(auth.uid() in (v_quote.seller_id, v_quote.created_by, v_quote.assigned_to), false)
       or not exists (select 1 from public.discount_approval_requests r
                       where r.quote_id = p_quote_id and r.status = 'pending'
                         and r.seller_id is distinct from auth.uid())) then
    raise exception 'Apenas a gestão comercial vê a margem.' using errcode = '42501';
  end if;

  select count(*),
         count(*) filter (where coalesce(p.cost_price, 0) <= 0),
         sum(qi.quantity * qi.unit_price) filter (where p.cost_price > 0),
         sum(qi.quantity * p.cost_price)  filter (where p.cost_price > 0)
    into v_itens, v_sem_custo, v_venda, v_custo
    from public.quote_items qi
    left join public.products p on p.id = qi.product_id
   where qi.quote_id = p_quote_id;

  -- o desconto real (ja sem a margem de negociacao) incide sobre o preco de tabela do item
  v_venda := round(v_venda * (1 - coalesce(v_quote.real_discount_percent, 0) / 100.0), 2);

  return jsonb_build_object(
    'custo_disponivel', coalesce(v_custo, 0) > 0,
    'itens', v_itens,
    'itens_sem_custo', v_sem_custo,
    'multiplo_do_custo', case when v_gestao and v_custo > 0 then round(v_venda / v_custo, 2) end,
    'margem_percentual', case when v_gestao and v_custo > 0 and v_venda > 0
                              then round((v_venda - v_custo) / v_venda * 100, 1) end,
    'abaixo_de_2x', coalesce(v_custo > 0 and v_venda < 2 * v_custo, false)
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.fn_quotes_seller_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
begin
  -- O coordenador troca o vendedor do orcamento dos outros: nunca o autor, nunca o orcamento dele, nunca para si.
  -- O limite de desconto segue o vendedor: sem isso ele escaparia da aprovacao.
  if auth.uid() is not null and not public.is_coord_or_above(auth.uid())
     and (new.created_by is distinct from old.created_by or not public.is_gestao_comercial()
          or coalesce(auth.uid() in (old.seller_id, old.created_by, old.assigned_to, new.seller_id), false)) then
    raise exception 'Só a gestão comercial pode trocar o vendedor de um orçamento.'
      using errcode = '42501', hint = 'vendedor_do_orcamento';
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.fn_audit_discount_approval()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_event text; v_actor_role text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_event := 'requested'; v_actor_role := 'seller';
    INSERT INTO public.discount_approval_audit(request_id, quote_id, actor_id, actor_role, event, requested_discount_percent, max_allowed_percent, seller_notes)
    VALUES (NEW.id, NEW.quote_id, NEW.seller_id, v_actor_role, v_event, NEW.requested_discount_percent, NEW.max_allowed_percent, NEW.seller_notes);
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status IN ('approved','rejected','expired') THEN  -- somente status terminais aceitos pelo CHECK de discount_approval_requests
      v_event := NEW.status;
      v_actor_role := CASE
        WHEN NEW.admin_id IS NOT NULL AND public.has_role(NEW.admin_id, 'supervisor'::app_role) THEN 'supervisor'
        WHEN public.has_role(NEW.admin_id, 'coordenador'::app_role)
             AND NOT public.is_supervisor_or_above(NEW.admin_id) THEN 'coordenador'
        WHEN NEW.admin_id IS NOT NULL THEN 'admin' ELSE 'system' END;
      INSERT INTO public.discount_approval_audit(request_id, quote_id, actor_id, actor_role, event, requested_discount_percent, max_allowed_percent, admin_notes, seller_notes)
      VALUES (NEW.id, NEW.quote_id, NEW.admin_id, v_actor_role, v_event, NEW.requested_discount_percent, NEW.max_allowed_percent, NEW.admin_notes, NEW.seller_notes);
    END IF;
  END IF;
  RETURN NEW;
END; $function$;

drop policy if exists coordenador_le on public.quotes;
create policy coordenador_le on public.quotes for select to authenticated
  using ((select public.has_role(auth.uid(), 'coordenador'::public.app_role)) and public.coordenador_ve_orcamento(id));
drop policy if exists coordenador_le on public.quote_items;
create policy coordenador_le on public.quote_items for select to authenticated
  using ((select public.has_role(auth.uid(), 'coordenador'::public.app_role)) and public.coordenador_ve_orcamento(quote_id));
drop policy if exists coordenador_le on public.quote_versions;
create policy coordenador_le on public.quote_versions for select to authenticated
  using ((select public.has_role(auth.uid(), 'coordenador'::public.app_role)) and public.coordenador_ve_orcamento(quote_id));
drop policy if exists coordenador_le on public.quote_history;
create policy coordenador_le on public.quote_history for select to authenticated
  using ((select public.has_role(auth.uid(), 'coordenador'::public.app_role)) and public.coordenador_ve_orcamento(quote_id));
drop policy if exists coordenador_le on public.discount_approval_requests;
create policy coordenador_le on public.discount_approval_requests for select to authenticated
  using ((select public.has_role(auth.uid(), 'coordenador'::public.app_role)) and public.coordenador_ve_orcamento(quote_id));
drop policy if exists coordenador_le on public.quote_item_personalizations;
create policy coordenador_le on public.quote_item_personalizations for select to authenticated
  using ((select public.has_role(auth.uid(), 'coordenador'::public.app_role)) and exists (
    select 1 from public.quote_items i where i.id = quote_item_id and public.coordenador_ve_orcamento(i.quote_id)));
drop policy if exists coordenador_le on public.discount_approval_audit;
create policy coordenador_le on public.discount_approval_audit for select to authenticated
  using ((select public.has_role(auth.uid(), 'coordenador'::public.app_role)) and exists (
    select 1 from public.discount_approval_requests r where r.id = request_id and public.coordenador_ve_orcamento(r.quote_id)));
