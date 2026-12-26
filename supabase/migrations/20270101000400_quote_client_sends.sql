-- Resgate da PR #5759 (barramento de eventos e registro de envio do orcamento).
--
-- O restante da #5759 (tabelas outbox/evento_inbox/evento_destinos/outbox_entregas/
-- evento_publicacao_falha e as 11 funcoes eventos_*) ja entra integralmente pelas
-- migrations do kit promo-tarefas 0.20.1 (20270101000000_promo_eventos.sql), que e
-- superset dessas definicoes. O que era EXCLUSIVO da #5759 - e que nenhuma outra PR
-- traz - e o registro do envio do orcamento ao cliente, preservado aqui:
--
--   public.quote_client_sends          um registro por envio (whatsapp|email)
--   public.registrar_envio_orcamento()  grava o envio e publica orcamento.enviado@1
--
-- Testado em Postgres 16 com a suite completa da #5759
-- (tests/sql/envio-orcamento/: fixture -> migration -> reaplicacao -> test.sql).

create table if not exists public.quote_client_sends (
  id              uuid primary key default gen_random_uuid(),
  -- o envio e historico: apagar o orcamento nao apaga o registro do envio
  quote_id        uuid references public.quotes(id) on delete set null,
  quote_number    text not null,
  organization_id uuid not null references public.organizations(id),
  canal           text not null check (canal in ('whatsapp', 'email')),
  sent_by         uuid not null,
  sent_at         timestamptz not null default now(),
  -- id do evento na outbox; nulo quando o fato ficou guardado sem destino ativo ou sem empresa
  evento_id       uuid
  , archived_at timestamptz
);
create index if not exists quote_client_sends_quote_idx on public.quote_client_sends (quote_id, sent_at desc);
create index if not exists quote_client_sends_org_idx on public.quote_client_sends (organization_id, sent_at desc);

comment on table public.quote_client_sends is
  'Um registro por envio do orcamento ao cliente (WhatsApp ou e-mail). Gravado so por registrar_envio_orcamento.';

alter table public.quote_client_sends enable row level security;
revoke all on public.quote_client_sends from public, anon, authenticated;
grant select on public.quote_client_sends to authenticated;
grant all on public.quote_client_sends to service_role;

drop policy if exists quote_client_sends_select_scope on public.quote_client_sends;
create policy quote_client_sends_select_scope on public.quote_client_sends
  for select to authenticated
  using (
    public.user_is_org_member(organization_id)
    and (
      public.is_coord_or_above((select auth.uid()))
      or sent_by = (select auth.uid())
      or exists (
        select 1 from public.quotes q
         where q.id = quote_client_sends.quote_id
           and ((select auth.uid()) in (q.seller_id, q.created_by, q.assigned_to))
      )
    )
  );

create or replace function public.registrar_envio_orcamento(p_quote_id uuid, p_canal text)
returns uuid
language plpgsql
security definer
set search_path = ''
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
  -- entrega" e deixa evento_id nulo (a view evento_fila_saude ja mostra a linha).
  if v_evento is not null and v_evento <> 'sem_destino_ativo' then
    update public.quote_client_sends set evento_id = v_evento::uuid where id = v_envio;
  end if;
  return v_envio;
end;
$$;

comment on function public.registrar_envio_orcamento(uuid, text) is
  'Registra o envio do orcamento ao cliente por um canal (whatsapp|email) e publica orcamento.enviado@1.';

revoke all on function public.registrar_envio_orcamento(uuid, text) from public, anon;
revoke execute on function public.registrar_envio_orcamento(uuid, text) from anon;
grant execute on function public.registrar_envio_orcamento(uuid, text) to authenticated, service_role;

-- =============================================================================
-- Destinos do barramento (resgate da PARTE 3 da #5759).
--
-- Cadastrados DESLIGADOS: enquanto `ativo = false`, `eventos_publicar` nao
-- entrega e guarda o fato em evento_publicacao_falha com motivo 'sem_destino'
-- (visivel em evento_fila_saude). Ligar so depois que o segredo
-- PROMO_EVENTOS_<DESTINO> existir no vault e a rota responder.
-- A URL e endpoint publico do projeto; o segredo nunca fica na migration.
--
-- E064b (Gate 0, SSOT): os project-refs de champions e singu NAO entram aqui.
-- Sao outros projetos Supabase, e um ref escrito em SQL executavel vira acoplamento
-- de ambiente — o mesmo motivo pelo qual `get_edge_functions_base_url()` so resolve a
-- base DESTE projeto (GUC `app.edge_functions_base_url` ou vault
-- `EDGE_FUNCTIONS_BASE_URL`), nunca a de terceiros. Enquanto o endereco real nao for
-- publicado pelo dono de cada sistema, a linha nasce no mesmo padrao do destino
-- `zapp` em 20270101000300: placeholder inativo, edge pula, evento fica na outbox.
-- Trocar a URL e `update public.evento_destinos set url = ..., ativo = true` — sem
-- migration nova e sem deploy aqui.
-- =============================================================================
insert into public.evento_destinos (nome, url, tipos, segredo_env, ativo)
values
  ('champions', 'https://placeholder.invalid/functions/v1/eventos-inbox',
   array['orcamento.enviado'], 'PROMO_EVENTOS_CHAMPIONS', false),
  ('singu', 'https://placeholder.invalid/functions/v1/eventos-inbox',
   array['orcamento.enviado'], 'PROMO_EVENTOS_SINGU', false)
on conflict (nome) do nothing;
