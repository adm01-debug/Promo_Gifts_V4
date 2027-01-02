CREATE OR REPLACE FUNCTION public.fn_quotes_recalc_from_header()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
begin
  if exists (select 1 from public.quote_items i where i.quote_id = new.id) then
    perform public.fn_quote_recalcular_totais(new.id);
  end if;
  -- a trava do desconto so dispara em INSERT/UPDATE: confere aqui a regra do desconto sobre o total conferido
  -- orcamento fechado em transacao anterior nao passa por trava: quem fecha assim ja foi conferido
  if new.status in ('approved', 'converted') then
    return null;
  end if;
  if coalesce(new.discount_percent, 0) > 0 and new.subtotal > 0 then
    if new.discount_percent > 50 then
      raise exception 'Desconto de % nao permitido: o maximo e 50 por cento.', new.discount_percent
        using errcode = '23514';
    end if;
    -- orcamento fechado nesta transacao tambem nao volta a pending pelo desconto de linha/percentual novo
    -- (a aprovacao ja foi dada); o resto: a decisao do gestor fica gravada e so volta a pending se subir
    -- so vale para desconto antigo ja efetivo: o percentual do rascunho novo nao vira pending aqui
    if new.status not in ('approved', 'converted')
       and coalesce(new.discount_percent, 0) > 10
       and coalesce(old.discount_percent, 0) > 10
       and coalesce(new.real_discount_percent, 0) > 10
       and coalesce(new.discount_approval_status, '') not in ('approved', 'pending', 'rejected')
       and coalesce(new.discount_percent, 0) > coalesce(old.discount_percent, 0) then
      update public.quotes
         set discount_approval_status = 'pending'
       where id = new.id
         and coalesce(discount_approval_status, '') not in ('approved', 'pending', 'rejected');
    end if;
  end if;
  return null;
end;
$function$
