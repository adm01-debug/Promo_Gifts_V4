CREATE OR REPLACE FUNCTION public.enviar_orcamento_ao_cliente(p_quote_id uuid, p_canais text[], p_cadencia_id text DEFAULT NULL::text, p_cadencia_nome text DEFAULT NULL::text, p_validade date DEFAULT NULL::date, p_simular boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO '', 'pg_temp'
AS $function$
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

  if v_quote.contact_id is null then
    -- sem contato o evento sairia incompleto (mesmo tratamento de registrar_envio_orcamento)
    insert into public.evento_publicacao_falha (tipo, chave_negocio, origem, motivo)
    values ('orcamento.enviado', 'orcamento:' || v_quote.id || ':enviado:' || v_ref, 'gifts', 'sem_contato_do_singu');
    return jsonb_build_object('ok', true, 'envios', to_jsonb(v_envios), 'aviso_champions', 'sem_contato');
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
$function$
