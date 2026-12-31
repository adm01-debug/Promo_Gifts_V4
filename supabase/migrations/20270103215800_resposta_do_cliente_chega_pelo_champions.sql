-- Resposta do cliente ao orcamento: chega so pelo Promo Champions, e passa a incluir "mudanca pedida".
--
-- Rollback: supabase/rollbacks/20270103215800_rollback.sql
--
-- 1. O cliente pede mudanca no Champions; o texto fica em quote_change_requests, visivel a quem vende o orcamento e a
--    supervisao da empresa dele. O orcamento enviado volta para edicao e nao e marcado como recusado. O texto nao vai
--    para crm_callback_events, historico, aviso nem mensagem de erro.
-- 2. Os campos com a resposta do cliente seguem a porta que ja vale para o status aprovado, recusado e convertido: quem
--    grava e fn_apply_crm_callback. Administrador corrige, com registro em admin_audit_log.
-- Aplicar antes de publicar receive-crm-callback. Nao muda dado. Reaplicavel.

-- 1. mudanca pedida ------------------------------------------------------------------------------------------------
alter table public.crm_callback_events drop constraint if exists chk_crm_callback_events_event_type;
alter table public.crm_callback_events drop constraint if exists crm_callback_events_event_type_chk;
alter table public.crm_callback_events add constraint chk_crm_callback_events_event_type
  check (event_type in ('approved', 'rejected', 'order_created', 'sent_to_client', 'expired', 'change_requested'));

create table if not exists public.quote_change_requests (
  id             uuid primary key,
  quote_id       uuid not null references public.quotes(id) on delete cascade,
  change_text    text not null check (char_length(change_text) between 3 and 2000),
  change_channel text not null check (change_channel in ('whatsapp', 'email', 'telefone', 'reuniao')),
  occurred_at    timestamptz not null,
  reopened       boolean not null default false,
  created_at     timestamptz not null default now()
);
comment on table public.quote_change_requests is
  'Mudancas que o cliente pediu no orcamento, vindas do Promo Champions. id = champions_mudanca_id.';
create index if not exists quote_change_requests_quote_id_idx on public.quote_change_requests (quote_id, occurred_at desc);
alter table public.quote_change_requests enable row level security;
revoke all on public.quote_change_requests from public, anon, authenticated;
grant select on public.quote_change_requests to authenticated;
grant all on public.quote_change_requests to service_role;
drop policy if exists quote_change_requests_ler on public.quote_change_requests;
create policy quote_change_requests_ler on public.quote_change_requests for select to authenticated
  using (exists (
    select 1 from public.quotes q
     where q.id = quote_id
       and (q.seller_id = (select auth.uid())
            or (public.is_supervisor_or_above((select auth.uid())) and public.user_is_org_member(q.organization_id)))));

create or replace function public.fn_registrar_mudanca_pedida(
  p_quote_id uuid, p_mudanca_id uuid, p_texto text, p_canal text, p_quando timestamptz
)
returns table (applied boolean, detail text)
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_quote public.quotes%rowtype;
  v_novo text;
begin
  select * into v_quote from public.quotes where id = p_quote_id for update;
  if not found then
    return query select false, 'quote_not_found'::text;
    return;
  end if;
  if exists (select 1 from public.quote_change_requests where id = p_mudanca_id) then
    return query select true, 'ja_registrada'::text;
    return;
  end if;

  v_novo := case
    when v_quote.status in ('sent', 'viewed') and (v_quote.valid_until is null or v_quote.valid_until >= current_date) then 'pending'
    when v_quote.status in ('rejected', 'expired') then 'draft'
  end;
  insert into public.quote_change_requests (id, quote_id, change_text, change_channel, occurred_at, reopened)
  values (p_mudanca_id, p_quote_id, p_texto, p_canal, p_quando, v_novo is not null);

  if v_novo is not null then
    update public.quotes set status = v_novo, updated_at = now() where id = p_quote_id;
  end if;

  if v_quote.seller_id is not null then
    insert into public.quote_history (quote_id, user_id, action, description, metadata)
    values (p_quote_id, v_quote.seller_id, 'client_change_requested', 'Cliente pediu mudança no orçamento (Promo Champions).',
            jsonb_build_object('mudanca_id', p_mudanca_id, 'canal', p_canal, 'status_anterior', v_quote.status));
    insert into public.workspace_notifications (user_id, title, message, type, category, action_url, metadata)
    values (v_quote.seller_id, 'Cliente pediu mudança',
            'O cliente pediu uma mudança no orçamento ' || coalesce(v_quote.quote_number, '') ||
              case when v_novo is not null then '. Ele já está aberto para edição.' else '. Veja o que ele pediu no orçamento.' end,
            'warning', 'quotes', '/orcamentos/' || p_quote_id,
            jsonb_build_object('quote_id', p_quote_id, 'mudanca_id', p_mudanca_id));
  end if;
  return query select true, case when v_novo is null then 'registrada_sem_reabrir:' || v_quote.status else 'reaberto:' || v_novo end;
end;
$$;
revoke all on function public.fn_registrar_mudanca_pedida(uuid, uuid, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.fn_registrar_mudanca_pedida(uuid, uuid, text, text, timestamptz) to service_role;
comment on function public.fn_registrar_mudanca_pedida(uuid, uuid, text, text, timestamptz) is
  'Registra a mudanca pedida pelo cliente e reabre o orcamento enviado. So a edge receive-crm-callback chama.';

-- 2. resposta do cliente so pela porta ------------------------------------------------------------------------------
create or replace function public.fn_quotes_resposta_do_cliente()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_antes jsonb := '{}';
  v_depois jsonb;
begin
  v_depois := jsonb_build_object('client_response', new.client_response, 'client_response_at', new.client_response_at,
    'client_response_notes', new.client_response_notes, 'client_feedback', new.client_feedback,
    'approved_by_client_name', new.approved_by_client_name, 'approved_at', new.approved_at, 'viewed_at', new.viewed_at);
  if tg_op = 'UPDATE' then
    v_antes := jsonb_build_object('client_response', old.client_response, 'client_response_at', old.client_response_at,
      'client_response_notes', old.client_response_notes, 'client_feedback', old.client_feedback,
      'approved_by_client_name', old.approved_by_client_name, 'approved_at', old.approved_at, 'viewed_at', old.viewed_at);
  end if;
  if jsonb_strip_nulls(v_depois) = jsonb_strip_nulls(v_antes) then
    return new;
  end if;
  -- a mesma porta de fn_quotes_block_champions_owned_status: so fn_apply_crm_callback liga a flag, em volta do UPDATE
  if v_uid is null and current_setting('promo.quote_status_from_champions', true) = 'on' then
    return new;
  end if;
  if v_uid is not null and public.has_role(v_uid, 'admin'::public.app_role) then
    insert into public.admin_audit_log (user_id, action, resource_type, resource_id, source, status, details)
    values (v_uid, 'quote_client_response_corrected', 'quote', new.id::text, 'fn_quotes_resposta_do_cliente', 'success',
            jsonb_build_object('antes', v_antes, 'depois', v_depois));
    return new;
  end if;
  raise exception 'A resposta do cliente chega pelo Promo Champions e não é editada aqui.' using errcode = '42501';
end;
$$;
revoke all on function public.fn_quotes_resposta_do_cliente() from public, anon, authenticated;
drop trigger if exists trg_quotes_resposta_do_cliente on public.quotes;
create trigger trg_quotes_resposta_do_cliente
  before insert or update of client_response, client_response_at, client_response_notes, client_feedback,
    approved_by_client_name, approved_at, viewed_at on public.quotes
  for each row execute function public.fn_quotes_resposta_do_cliente();
