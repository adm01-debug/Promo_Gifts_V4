-- E229 (30/12/2026): o envio do orcamento sem contato do Singu ficava invisivel.
--
-- `registrar_envio_orcamento` (20270101000400) monta ids com jsonb_strip_nulls:
-- orcamento sem contact_id ia sem `singu_contato_id`, e `pedido.formalizado` exige
-- o contato (Singu_V2), entao o pedido sairia sem saber para quem. A funcao grava
-- a falha certa em `evento_publicacao_falha`, mas com motivo `sem_empresa_do_singu`,
-- e as duas views de saude do barramento (20270101000000) so contam
-- motivo = 'sem_destino'. Resultado: o vendedor enviou, ninguem recebeu aviso do
-- problema e o painel (`evento_fila_saude` / `evento_fila_motivos`) dizia tudo bem.
--
-- Duas correcoes, nenhuma muda o que ja foi entregue:
--   1. view   - `sem_destino` passa a contar toda publicacao que nao chegou a
--               outbox (`evento_id is null`), qualquer que seja o motivo.
--   2. motivo - quando falta o contato, o motivo e proprio (`sem_contato_do_singu`);
--               quando falta a empresa, continua `sem_empresa_do_singu`. A funcao
--               `registrar_envio_orcamento(uuid, text)` mantem a mesma assinatura,
--               o mesmo retorno e o mesmo comportamento para o site.
--
-- Reaplicavel (create or replace). Aplicar pelo workflow db-apply-migration.yml.
-- Rollback: supabase/rollbacks/20270104090000_rollback.sql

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

comment on function public.registrar_envio_orcamento(uuid, text) is
  'Registra o envio do orcamento ao cliente e publica orcamento.enviado@1. Sem empresa ou sem contato do Singu, grava a falha em evento_publicacao_falha e nao publica.';

revoke all on function public.registrar_envio_orcamento(uuid, text) from public, anon;
grant execute on function public.registrar_envio_orcamento(uuid, text) to authenticated;

create or replace view public.evento_fila_saude as
select d.nome                                                           as destino,
       d.ativo,
       count(*) filter (where e.status = 'pendente')                    as pendentes,
       count(*) filter (where e.status in ('erro', 'enviando') and e.ultimo_erro is not null) as com_erro,
       count(*) filter (where e.status = 'morto')                       as mortos,
       (select count(*) from public.evento_publicacao_falha f where f.evento_id is null and f.republicado_em is null) as sem_destino,
       coalesce(round(extract(epoch from (now() - min(o.ocorrido_em)
         filter (where e.status in ('pendente', 'erro', 'enviando')))) / 60.0, 2), 0) as idade_minutos
  from public.evento_destinos d
  left join public.outbox_entregas e on e.destino = d.nome
  left join public.outbox o on o.evento_id = e.evento_id
 group by d.nome, d.ativo;
revoke all on public.evento_fila_saude from public, anon, authenticated;
grant select on public.evento_fila_saude to service_role;

create or replace view public.evento_fila_motivos as
select coalesce(f.motivo, 'sem_destino')::text          as motivo,
       null::text                                       as destino,
       count(*)::bigint                                 as quantidade,
       min(f.criado_em)                                 as mais_antiga
  from public.evento_publicacao_falha f
 where f.evento_id is null and f.republicado_em is null
 group by 1
union all
select 'entrega_morta', e.destino, count(*), min(e.proxima_tentativa_em)
  from public.outbox_entregas e
 where e.status = 'morto'
 group by e.destino
union all
select 'entrega_com_erro', e.destino, count(*), min(e.proxima_tentativa_em)
  from public.outbox_entregas e
 where e.status = 'erro'
 group by e.destino
union all
select 'inbox_com_erro', null, count(*), min(x.primeiro_em)
  from public.evento_inbox_erros x
 where x.resolvido_em is null;
revoke all on public.evento_fila_motivos from public, anon, authenticated;
grant select on public.evento_fila_motivos to service_role;
