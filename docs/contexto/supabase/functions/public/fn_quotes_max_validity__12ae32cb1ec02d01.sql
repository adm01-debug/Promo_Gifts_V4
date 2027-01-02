CREATE OR REPLACE FUNCTION public.fn_quotes_max_validity()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO '', 'pg_temp'
AS $function$
declare
  v_dias    integer;
  v_hoje    date := (now() at time zone 'America/Sao_Paulo')::date;
  v_teto    date;
  v_mudou   boolean := true;
  v_entrou  boolean := true;
begin
  select r.validity_days into v_dias from public.quote_commercial_rules r;
  v_dias := coalesce(v_dias, 7);
  v_teto := v_hoje + v_dias;

  if tg_op = 'UPDATE' then
    -- limpar a data de proposta enviada e vigente mantem a validade ja enviada
    if new.valid_until is null and old.sent_at is not null and old.valid_until >= v_hoje then
      new.valid_until := old.valid_until;
    end if;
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
      v_dias, to_char(v_teto, 'DD/MM/YYYY')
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
$function$
