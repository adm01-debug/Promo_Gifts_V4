-- Desfaz 20270106100000_validade_editavel_pelo_coordenador.sql.
-- Devolve a funcao de validade ao texto de 20270105140000 (7 fixo) e a politica ao de
-- 20270103100000. A coluna validity_days fica, com o valor gravado, sem uso: retirar
-- apagaria o dado, e a tela volta a funcionar sem depender dele.
-- Reaplicavel. Nao apaga linha nenhuma.

-- A tela le o parametro: volta para 7 para nao oferecer prazo que o banco recusaria.
-- O valor anterior fica na trilha de auditoria da tabela.
update public.quote_commercial_rules set validity_days = 7 where validity_days <> 7;

revoke update (validity_days) on public.quote_commercial_rules from authenticated;

drop policy if exists quote_commercial_rules_update on public.quote_commercial_rules;
create policy quote_commercial_rules_update on public.quote_commercial_rules
  for update to authenticated
  using (public.is_coord_or_above((select auth.uid())))
  with check (public.is_coord_or_above((select auth.uid())));

create or replace function public.fn_quotes_max_validity()
returns trigger
language plpgsql
security invoker
set search_path = '', pg_temp
as $$
declare
  c_dias    constant integer := 7;
  v_hoje    date := (now() at time zone 'America/Sao_Paulo')::date;
  v_teto    date := (now() at time zone 'America/Sao_Paulo')::date + c_dias;
  v_mudou   boolean := true;
  v_entrou  boolean := true;
begin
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
revoke all on function public.fn_quotes_max_validity() from public, anon, authenticated;

