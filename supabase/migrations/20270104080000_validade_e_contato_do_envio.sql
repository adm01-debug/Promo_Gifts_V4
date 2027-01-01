-- Corrige tres buracos das regras comerciais do orcamento (#6225, roteiro da SEQUENCIA, 31/12/2026):
--   1. Proposta ja enviada que volta com validade nula ganhava 7 dias novos: o prazo padrao so vale para
--      proposta que ainda nao saiu (sem sent_at). Nas enviadas, validade nula e recusada como as demais.
--   2. Envio de orcamento com empresa do Singu mas sem o contato (contact_id nulo) gravava so sem_destino:
--      o destino exige o contato e a falha sem_contato_do_singu nao aparecia. Agora grava o motivo certo.
--   3. Aviso de margem ignorava o desconto dado na linha: com desconto no item a margem real saia maior do
--      que e. Passa a descontar tambem o que a linha descontou.
-- Rollback: supabase/rollbacks/20270104080000_rollback.sql

begin;

-- 1) validade padrao so para proposta que ainda nao foi enviada --------------------------------
create or replace function public.fn_quotes_max_validity()
returns trigger
language plpgsql
set search_path to 'pg_catalog', 'public'
as $function$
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

  -- proposta que sai do rascunho sem data vale o prazo padrao; enviada nao ganha prazo novo
  if new.valid_until is null and new.status in ('pending', 'pending_approval', 'sent')
     and (tg_op = 'INSERT' or old.sent_at is null) then
    new.valid_until := coalesce(new.sent_at::date + c_dias, v_teto);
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

  -- proposta enviada tem data: tirar a validade e recusado, nao reinventado
  if tg_op = 'UPDATE' and v_mudou and new.valid_until is null and old.sent_at is not null then
    raise exception 'Esta proposta já foi enviada. A validade pode ser reduzida, nunca apagada.'
      using errcode = '23514', hint = 'validade_obrigatoria';
  end if;

  return new;
end;
$function$;
revoke all on function public.fn_quotes_max_validity() from public, anon, authenticated;

-- 2) envio sem contato do Singu registra a falha certa ------------------------------------------
create or replace function public.enviar_orcamento_ao_cliente(
  p_quote_id      uuid,
  p_canais        text[],
  p_cadencia_id   text default null,
  p_cadencia_nome text default null,
  p_validade      date default null,
  p_simular       boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $function$
declare
  v_uid    uuid := nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
  v_quote  public.quotes%rowtype;
  v_agora  timestamptz := now();
  v_ref    text := coalesce(p_ref, 'env:' || to_char(now() at time zone 'UTC', 'YYYYMMDDHH24MISSMS'));
  v_canal  text;
  v_envio  uuid;
  v_envios uuid[] := '{}';
  v_cad    text := p_cadencia_id;
  v_nome   text := p_cadencia_nome;
  v_evento text;
begin
  if v_uid is null then
    raise exception 'sem_sessao' using errcode = '42501';
  end if;
  select * into v_quote from public.quotes where id = p_quote_id;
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

  update public.quotes
     set status = case when status = 'pending' then 'sent' else status end,
         valid_until = v_quote.valid_until,
         last_sent_at = v_agora
   where id = p_quote_id
   returning * into v_quote;

  foreach v_canal in array p_canais loop
    insert into public.quote_client_sends
      (quote_id, quote_number, organization_id, canal, sent_by, sent_at, cadencia_id, cadencia_nome)
    values (v_quote.id, v_quote.quote_number, v_quote.organization_id, v_canal, v_uid, v_agora,
            v_cad, case when v_cad is not null then v_nome end)
    returning id into v_envio;
    v_envios := v_envios || v_envio;
  end loop;

  if v_quote.client_id is null then
    insert into public.evento_publicacao_falha (tipo, chave_negocio, origem, motivo)
    values ('orcamento.enviado', 'orcamento:' || v_quote.id || ':enviado:' || v_ref, 'gifts', 'sem_empresa_do_singu');
    return jsonb_build_object('ok', true, 'envios', to_jsonb(v_envios), 'aviso_champions', 'sem_empresa');
  end if;

  -- o destino exige o contato da pessoa: sem ele o evento seria recusado la
  if v_quote.contact_id is null then
    insert into public.evento_publicacao_falha (tipo, chave_negocio, origem, motivo)
    values ('orcamento.enviado', 'orcamento:' || v_quote.id || ':enviado:' || v_ref, 'gifts', 'sem_contato_do_singu');
    return jsonb_build_object('ok', true, 'envios', to_jsonb(v_envios), 'aviso_champions', 'sem_contato');
  end if;

  v_evento := public.eventos_publicar(
    'orcamento.enviado', 'gifts',
    jsonb_strip_nulls(jsonb_build_object(
      'numero',      v_quote.quote_number,
      'canais',      to_jsonb(p_canais),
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
  return jsonb_build_object('ok', true, 'envios', to_jsonb(v_envios), 'aviso_champions', 'guardado');
end;
$function$;
revoke all on function public.enviar_orcamento_ao_cliente(uuid, text[], text, text, date, boolean) from public, anon;
grant execute on function public.enviar_orcamento_ao_cliente(uuid, text[], text, text, date, boolean) to authenticated, service_role;
comment on function public.enviar_orcamento_ao_cliente(uuid, text[], text, text, date, boolean) is
  'Registra o envio do orcamento (um por canal), marca como enviado e publica orcamento.enviado@1 com a cadencia escolhida. Sem empresa ou sem contato, grava a falha com o motivo certo.';

-- 3) aviso de margem enxerga o desconto dado na linha ------------------------------------------
create or replace function public.quote_margin_alert(p_quote_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_quote     public.quotes%rowtype;
  v_venda     numeric;
  v_custo     numeric;
  v_itens     integer;
  v_sem_custo integer;
  v_linhas    numeric;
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
         sum(qi.quantity * p.cost_price)  filter (where p.cost_price > 0),
         sum(qi.subtotal)                 filter (where p.cost_price > 0)
    into v_itens, v_sem_custo, v_venda, v_custo, v_linhas
    from public.quote_items qi
    left join public.products p on p.id = qi.product_id
   where qi.quote_id = p_quote_id;

  -- o desconto real (ja sem a margem de negociacao) incide sobre o preco de tabela do item; o que a linha
  -- descontou sai junto, senao a margem com desconto no item aparecia maior do que e
  v_venda := round(v_venda * (1 - coalesce(v_quote.real_discount_percent, 0) / 100.0), 2)
             - greatest(0, coalesce(v_venda, 0) - coalesce(v_linhas, 0));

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
revoke all on function public.quote_margin_alert(uuid) from public, anon, authenticated;
grant execute on function public.quote_margin_alert(uuid) to authenticated, service_role;

commit;