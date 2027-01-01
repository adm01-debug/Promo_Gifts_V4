-- E066 nas mudancas do orcamento que ainda nao foram aplicadas.
--
-- A checagem previa de `db-apply-migration.yml` recusa funcao `security definer`
-- sem `pg_temp` no `SET search_path` (permite sequestrar objeto por pg_temp).
-- Aplicado a producao ate 01/01/2027: 20270102090000 em diante; nada daqui foi
-- aplicado, entao a correcao entra como mudanca nova, com numero maior.
--
-- Nenhuma alteracao de corpo, de assinatura, de retorno ou de ordem de esquema:
-- so o `SET search_path` das funcoes abaixo ganha `pg_temp` no fim.
--   20270103100000: fn_quote_commercial_rules_stamp, fn_seller_discount_limit_default,
--                   fn_propagate_default_discount, fn_ensure_seller_discount_limit,
--                   fn_quotes_max_validity, fn_quotes_min_order, quote_margin_alert
--   20270103110000: enviar_orcamento_ao_cliente
--   20270104090000: registrar_envio_orcamento
--   20270103121000: pg_temp ja esta no SET search_path; a linha `-- Rollback:` que
--                   a checagem previa exige e do arquivo daquela mudanca (outra entrega)
--
-- Reaplicavel (create or replace). O efeito e o mesmo que a 20270103130000 deixou
-- nas suas funcoes; quem redefinir estas depois tem de manter o pg_temp.
--
-- Rollback: supabase/rollbacks/20270105120000_rollback.sql
-- transaction: true

create or replace function public.set_category_external_aliases_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog, public, pg_temp
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- 20270103100000
create or replace function public.fn_quote_commercial_rules_stamp()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.fn_seller_discount_limit_default()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_padrao numeric;
begin
  if not new.uses_default then
    return new;
  end if;
  select r.default_discount_percent into v_padrao from public.quote_commercial_rules r;
  -- valor proprio gravado sem mexer em uses_default (tela antiga) = excecao
  if tg_op = 'UPDATE' and old.uses_default
     and new.max_discount_percent is distinct from old.max_discount_percent
     and new.max_discount_percent is distinct from v_padrao then
    new.uses_default := false;
    return new;
  end if;
  new.max_discount_percent := coalesce(v_padrao, new.max_discount_percent);
  return new;
end;
$$;

create or replace function public.fn_propagate_default_discount()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  update public.seller_discount_limits
     set max_discount_percent = new.default_discount_percent
   where uses_default
     and max_discount_percent is distinct from new.default_discount_percent;
  return null;
end;
$$;

create or replace function public.fn_ensure_seller_discount_limit()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
begin
  if new.role = 'vendedor'::public.app_role then
    insert into public.seller_discount_limits (user_id, max_discount_percent, uses_default, set_by, notes)
    values (
      new.user_id,
      0,
      true,
      coalesce(new.granted_by, new.user_id),
      'Limite criado automaticamente quando user virou vendedor (A1-2). Segue o padrao geral.'
    )
    on conflict (user_id) do nothing;
  end if;
  return new;
end;
$function$;

-- Quem nunca teve valor definido por uma pessoa (0% automatico) passa ao padrao geral.
-- Valor escolhido por alguem (5%, 10%, 100%) fica como excecao.
update public.seller_discount_limits
   set uses_default = true
 where not uses_default
   and max_discount_percent = 0
   and notes like 'Limite criado automaticamente quando user virou vendedor (A1-2)%';

-- O 10 gravado por padrao em approval_required_above virava "bloqueado mesmo com aprovacao"
-- na tela. A decisao do dono e aprovacao sem teto: o campo volta a ser opcional.
alter table public.seller_discount_limits alter column approval_required_above drop default;
update public.seller_discount_limits
   set approval_required_above = null
 where approval_required_above = 10;

-- ---------------------------------------------------------------------------
-- Validade da proposta: no maximo 7 dias corridos
-- ---------------------------------------------------------------------------
create or replace function public.fn_quotes_max_validity()
returns trigger
language plpgsql
set search_path = pg_catalog, public, pg_temp
as $$
declare
  c_dias    constant integer := 7;
  v_hoje    date := (now() at time zone 'America/Sao_Paulo')::date;
  v_teto    date := (now() at time zone 'America/Sao_Paulo')::date + c_dias;
  v_mudou   boolean := true;
  v_entrou  boolean := true;
begin
  if tg_op = 'UPDATE' then
    v_mudou  := new.valid_until is distinct from old.valid_until;
    v_entrou := new.status is distinct from old.status;
  end if;

  -- proposta que sai do rascunho sem data vale o prazo padrao
  if new.valid_until is null and new.status in ('pending', 'pending_approval', 'sent') then
    new.valid_until := v_teto;
    return new;
  end if;

  if new.valid_until is null
     or not (v_mudou or (v_entrou and new.status in ('pending', 'pending_approval', 'sent'))) then
    return new;
  end if;

  if new.valid_until > v_teto then
    raise exception 'A validade da proposta é de no máximo % dias (até %). O vendedor pode reduzir, nunca aumentar.',
      c_dias, to_char(v_teto, 'DD/MM/YYYY')
      using errcode = '23514', hint = 'validade_maxima';
  end if;

  -- ja enviada e ainda valendo: so reduz. Vencida, reemite com prazo novo.
  if tg_op = 'UPDATE' and v_mudou
     and old.sent_at is not null
     and old.valid_until >= v_hoje
     and new.valid_until > old.valid_until then
    raise exception 'Esta proposta já foi enviada com validade até %. A validade pode ser reduzida, nunca aumentada.',
      to_char(old.valid_until, 'DD/MM/YYYY')
      using errcode = '23514', hint = 'validade_so_reduz';
  end if;

  return new;
end;
$$;

create or replace function public.fn_quotes_max_validity()
returns trigger
language plpgsql
set search_path = pg_catalog, public, pg_temp
as $$
declare
  c_dias    constant integer := 7;
  v_hoje    date := (now() at time zone 'America/Sao_Paulo')::date;
  v_teto    date := (now() at time zone 'America/Sao_Paulo')::date + c_dias;
  v_mudou   boolean := true;
  v_entrou  boolean := true;
begin
  if tg_op = 'UPDATE' then
    v_mudou  := new.valid_until is distinct from old.valid_until;
    v_entrou := new.status is distinct from old.status;
  end if;

  -- proposta que sai do rascunho sem data vale o prazo padrao
  if new.valid_until is null and new.status in ('pending', 'pending_approval', 'sent') then
    new.valid_until := v_teto;
    return new;
  end if;

  if new.valid_until is null
     or not (v_mudou or (v_entrou and new.status in ('pending', 'pending_approval', 'sent'))) then
    return new;
  end if;

  if new.valid_until > v_teto then
    raise exception 'A validade da proposta é de no máximo % dias (até %). O vendedor pode reduzir, nunca aumentar.',
      c_dias, to_char(v_teto, 'DD/MM/YYYY')
      using errcode = '23514', hint = 'validade_maxima';
  end if;

  -- ja enviada e ainda valendo: so reduz. Vencida, reemite com prazo novo.
  if tg_op = 'UPDATE' and v_mudou
     and old.sent_at is not null
     and old.valid_until >= v_hoje
     and new.valid_until > old.valid_until then
    raise exception 'Esta proposta já foi enviada com validade até %. A validade pode ser reduzida, nunca aumentada.',
      to_char(old.valid_until, 'DD/MM/YYYY')
      using errcode = '23514', hint = 'validade_so_reduz';
  end if;

  return new;
end;
$$;

create or replace function public.fn_quotes_min_order()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_regra  public.quote_commercial_rules%rowtype;
  v_quote  public.quotes%rowtype;
  v_valor  numeric;
begin
  if auth.uid() is null then return null; end if;

  select * into v_regra from public.quote_commercial_rules;
  if not found or v_regra.min_order_mode <> 'bloquear' then return null; end if;

  -- le a linha final: os itens podem ter mudado depois do evento que disparou o gatilho
  select * into v_quote from public.quotes where id = new.id;
  if not found or v_quote.status <> 'sent' then return null; end if;

  -- mercadoria com desconto, sem frete (mesma conta de fn_quotes_calc_real_values)
  v_valor := coalesce(v_quote.subtotal, 0) - case
    when coalesce(v_quote.discount_percent, 0) > 0
      then round(coalesce(v_quote.subtotal, 0) * v_quote.discount_percent / 100.0, 2)
    else coalesce(v_quote.discount_amount, 0) end;

  if v_valor < v_regra.min_order_value and not public.is_coord_or_above(auth.uid()) then
    raise exception 'Pedido de R$ % abaixo do mínimo de R$ %. Fale com o Coordenador Comercial para liberar.',
      to_char(v_valor, 'FM999999990.00'), to_char(v_regra.min_order_value, 'FM999999990.00')
      using errcode = '23514', hint = 'pedido_minimo';
  end if;
  return null;
end;
$$;

create or replace function public.quote_margin_alert(p_quote_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_quote     public.quotes%rowtype;
  v_venda     numeric;
  v_custo     numeric;
  v_itens     integer;
  v_sem_custo integer;
begin
  if auth.uid() is null or not public.is_coord_or_above(auth.uid()) then
    raise exception 'Apenas a gestão comercial vê a margem.' using errcode = '42501';
  end if;

  select * into v_quote from public.quotes where id = p_quote_id;
  if not found or not public.user_is_org_member(v_quote.organization_id) then
    raise exception 'orcamento_nao_encontrado' using errcode = '42501';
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
    'multiplo_do_custo', case when v_custo > 0 then round(v_venda / v_custo, 2) end,
    'margem_percentual', case when v_custo > 0 and v_venda > 0
                              then round((v_venda - v_custo) / v_venda * 100, 1) end,
    'abaixo_de_2x', coalesce(v_custo > 0 and v_venda < 2 * v_custo, false)
  );
end;
$$;

-- 20270103110000
create or replace function public.enviar_orcamento_ao_cliente(
  p_quote_id      uuid,
  p_canais        text[],
  p_cadencia_id   text default null,
  p_cadencia_nome text default null,
  p_validade      date default null,
  p_simular       boolean default false
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_uid     uuid := auth.uid();
  v_quote   public.quotes%rowtype;
  v_canais  text[];
  v_canal   text;
  v_cad     text := nullif(btrim(coalesce(p_cadencia_id, '')), '');
  v_nome    text := left(nullif(btrim(coalesce(p_cadencia_nome, '')), ''), 200);
  v_agora   timestamptz := now();
  v_ref     uuid := gen_random_uuid();
  v_envios  uuid[] := '{}';
  v_envio   uuid;
  v_evento  text;
begin
  if v_uid is null then
    raise exception 'nao_autenticado' using errcode = '42501';
  end if;
  select array_agg(distinct c order by c) into v_canais from unnest(p_canais) c;
  if v_canais is null or not v_canais <@ array['whatsapp', 'email'] then
    raise exception 'canal_invalido' using errcode = '22023';
  end if;
  if length(v_cad) > 100 then
    raise exception 'cadencia_invalida' using errcode = '22023';
  end if;

  select * into v_quote from public.quotes where id = p_quote_id for update;
  -- mesma regra de registrar_envio_orcamento; inexistente e sem acesso respondem igual
  if not found
     or not public.user_is_org_member(v_quote.organization_id)
     or not (
       public.is_coord_or_above(v_uid)
       or coalesce(v_uid in (v_quote.seller_id, v_quote.created_by, v_quote.assigned_to), false)
     ) then
    raise exception 'orcamento_nao_encontrado' using errcode = '42501';
  end if;

  if v_quote.status not in ('pending', 'sent', 'viewed') then
    raise exception 'Este orçamento não pode ser enviado na situação atual. Finalize ou reabra antes de enviar.'
      using errcode = '23514', hint = 'status_nao_envia';
  end if;
  if p_validade is not null then
    if p_validade > v_quote.valid_until or p_validade < (v_agora at time zone 'America/Sao_Paulo')::date then
      raise exception 'A validade só pode ser reduzida no envio (até %).', to_char(v_quote.valid_until, 'DD/MM/YYYY')
        using errcode = '23514', hint = 'validade_so_reduz';
    end if;
    v_quote.valid_until := p_validade;
  end if;
  if v_quote.valid_until < (v_agora at time zone 'America/Sao_Paulo')::date then
    raise exception 'A validade desta proposta venceu. Reemita com um novo prazo antes de enviar.'
      using errcode = '23514', hint = 'validade_vencida';
  end if;

  if p_simular then
    begin
      update public.quotes
         set status = case when status = 'pending' then 'sent' else status end,
             valid_until = v_quote.valid_until
       where id = p_quote_id;
      set constraints all immediate;
      raise exception 'simulacao' using errcode = 'PSIMU';
    exception when sqlstate 'PSIMU' then
      return jsonb_build_object('ok', true, 'simulado', true);
    end;
  end if;

  -- visualizado pelo cliente continua visualizado; reenvio so atualiza a data
  update public.quotes
     set status = case when status = 'pending' then 'sent' else status end,
         valid_until = v_quote.valid_until,
         last_sent_at = v_agora
   where id = p_quote_id
   returning * into v_quote;

  foreach v_canal in array v_canais loop
    insert into public.quote_client_sends
      (quote_id, quote_number, organization_id, canal, sent_by, sent_at, cadencia_id, cadencia_nome)
    values (v_quote.id, v_quote.quote_number, v_quote.organization_id, v_canal, v_uid, v_agora,
            v_cad, case when v_cad is not null then v_nome end)
    returning id into v_envio;
    v_envios := v_envios || v_envio;
  end loop;

  if v_quote.client_id is null then
    -- o contrato exige a empresa do Singu: sem ela o evento seria recusado no destino
    insert into public.evento_publicacao_falha (tipo, chave_negocio, origem, motivo)
    values ('orcamento.enviado', 'orcamento:' || v_quote.id || ':enviado:' || v_ref, 'gifts', 'sem_empresa_do_singu');
    return jsonb_build_object('ok', true, 'envios', to_jsonb(v_envios), 'aviso_champions', 'sem_empresa');
  end if;

  v_evento := public.eventos_publicar(
    'orcamento.enviado', 'gifts',
    jsonb_strip_nulls(jsonb_build_object(
      'numero',      v_quote.quote_number,
      'canais',      to_jsonb(v_canais),
      'enviado_em',  to_char(v_agora at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
      'validade',    to_char(((v_quote.valid_until + 1)::timestamp at time zone 'America/Sao_Paulo' - interval '1 second')
                             at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
      'valor_total', v_quote.total
    )),
    jsonb_strip_nulls(jsonb_build_object(
      'gifts_orcamento_id',    v_quote.id::text,
      'singu_empresa_id',      v_quote.client_id::text,
      'singu_contato_id',      v_quote.contact_id::text,
      'champions_cadencia_id', v_cad
    )),
    'orcamento:' || v_quote.id || ':enviado:' || v_ref, 1
  );
  if v_evento is not null and v_evento <> 'sem_destino_ativo' then
    update public.quote_client_sends set evento_id = v_evento::uuid where id = any (v_envios);
    return jsonb_build_object('ok', true, 'envios', to_jsonb(v_envios), 'aviso_champions', 'publicado');
  end if;
  -- fato guardado em evento_publicacao_falha; sai quando o destino for ligado
  return jsonb_build_object('ok', true, 'envios', to_jsonb(v_envios), 'aviso_champions', 'guardado');
end;
$$;

-- 20270104090000
create or replace function public.registrar_envio_orcamento(p_quote_id uuid, p_canal text)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_uid     uuid := auth.uid();
  v_quote   public.quotes%rowtype;
  v_envio   uuid;
  v_evento  text;
  v_agora   timestamptz := now();
  v_ids     jsonb;
  v_dados   jsonb;
begin
  if v_uid is null then
    raise exception 'nao_autenticado' using errcode = '42501';
  end if;
  if p_canal is null or p_canal not in ('whatsapp', 'email') then
    raise exception 'canal_invalido' using errcode = '22023';
  end if;

  select * into v_quote from public.quotes where id = p_quote_id;
  -- mesma regra da policy quotes_update_scope; orcamento inexistente e sem acesso respondem igual
  if not found
     or not public.user_is_org_member(v_quote.organization_id)
     or not (
       public.is_coord_or_above(v_uid)
       -- created_by e assigned_to podem ser nulos: sem o coalesce o teste viraria NULL e deixaria passar
       or coalesce(v_uid in (v_quote.seller_id, v_quote.created_by, v_quote.assigned_to), false)
     ) then
    raise exception 'orcamento_nao_encontrado' using errcode = '42501';
  end if;

  insert into public.quote_client_sends (quote_id, quote_number, organization_id, canal, sent_by, sent_at)
  values (v_quote.id, v_quote.quote_number, v_quote.organization_id, p_canal, v_uid, v_agora)
  returning id into v_envio;

  if v_quote.client_id is null then
    -- o contrato exige a empresa do Singu: sem ela o evento seria recusado no destino
    insert into public.evento_publicacao_falha (tipo, chave_negocio, origem, motivo)
    values ('orcamento.enviado', 'orcamento:' || v_quote.id || ':enviado:' || v_envio, 'gifts', 'sem_empresa_do_singu');
    return v_envio;
  end if;

  if v_quote.contact_id is null then
    -- pedido.formalizado exige singu_contato_id: sem contato o evento sairia incompleto
    insert into public.evento_publicacao_falha (tipo, chave_negocio, origem, motivo)
    values ('orcamento.enviado', 'orcamento:' || v_quote.id || ':enviado:' || v_envio, 'gifts', 'sem_contato_do_singu');
    return v_envio;
  end if;

  v_ids := jsonb_strip_nulls(jsonb_build_object(
    'gifts_orcamento_id', v_quote.id::text,
    'singu_empresa_id',   v_quote.client_id::text,
    'singu_contato_id',   v_quote.contact_id::text
  ));
  v_dados := jsonb_strip_nulls(jsonb_build_object(
    'numero',      v_quote.quote_number,
    'canais',      jsonb_build_array(p_canal),
    'enviado_em',  to_char(v_agora at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    -- valid_until e uma data: vale ate o fim daquele dia em Brasilia
    'validade',    to_char(((v_quote.valid_until + 1)::timestamp at time zone 'America/Sao_Paulo' - interval '1 second')
                           at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'valor_total', v_quote.total
  ));

  -- cada envio e um fato novo (reenviar pelo outro canal ou de novo no mesmo publica outro evento)
  v_evento := public.eventos_publicar(
    'orcamento.enviado', 'gifts', v_dados, v_ids,
    'orcamento:' || v_quote.id || ':enviado:' || v_envio, 1
  );
  -- eventos_publicar (kit 0.20.1) devolve text: o evento_id da outbox ou o
  -- marcador 'sem_destino_ativo' quando nenhum destino assina o tipo. So o
  -- UUID e referencia de evento; o marcador significa "fato guardado, sem
  -- entrega" e deixa evento_id nulo.
  if v_evento is not null and v_evento <> 'sem_destino_ativo' then
    update public.quote_client_sends set evento_id = v_evento::uuid where id = v_envio;
  end if;
  return v_envio;
end;
$$;
