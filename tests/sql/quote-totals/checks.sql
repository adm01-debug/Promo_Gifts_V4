-- Mesmos casos que src/hooks/quotes/__tests__/quoteTotalsParity.test.ts confere na tela.
create temp table caso as
  select ordinality as n, value as c from jsonb_array_elements(:'casos'::jsonb) with ordinality;
create temp table salvo (n bigint, id uuid);

do $$
declare r record; i record; p record; q uuid; it uuid;
begin
  for r in select * from caso loop
    insert into public.quotes (subtotal, total, negotiation_markup_percent, discount_percent, discount_amount, shipping_type, shipping_cost)
    values (0, 0, (r.c #>> '{quote,negotiation_markup_percent}')::numeric, (r.c #>> '{quote,discount_percent}')::numeric, 0,
            r.c #>> '{quote,shipping_type}', (r.c #>> '{quote,shipping_cost}')::numeric)
    returning id into q;
    insert into salvo values (r.n, q);
    for i in select value as v from jsonb_array_elements(r.c -> 'items') loop
      insert into public.quote_items (quote_id, quantity, unit_price, personalization_cost)
      values (q, (i.v ->> 'quantity')::int, (i.v ->> 'unit_price')::numeric,
              (select coalesce(sum((x ->> 'total_cost')::numeric), 0) from jsonb_array_elements(i.v -> 'personalizations') x))
      returning id into it;
      for p in select value as v from jsonb_array_elements(i.v -> 'personalizations') loop
        insert into public.quote_item_personalizations (quote_item_id, total_cost) values (it, (p.v ->> 'total_cost')::numeric);
      end loop;
    end loop;
    update public.quotes set discount_amount = (r.c #>> '{quote,discount_amount}')::numeric
     where id = q and discount_percent = 0;
  end loop;
end $$;
set constraints all immediate;

do $$
declare v_ruins integer;
begin
  select count(*) into v_ruins
    from salvo s join public.quotes z on z.id = s.id join caso k on k.n = s.n
   where (z.subtotal, z.real_subtotal, z.discount_amount, z.total, z.real_discount_percent) is distinct from
         ((k.c #>> '{esperado,subtotal}')::numeric, (k.c #>> '{esperado,realSubtotal}')::numeric,
          (k.c #>> '{esperado,discountAmount}')::numeric, (k.c #>> '{esperado,total}')::numeric,
          (k.c #>> '{esperado,realDiscountPercent}')::numeric);
  if v_ruins > 0 then raise exception 'banco e tela divergem em % caso(s)', v_ruins; end if;
end $$;

-- total mandado pela tela nao vale: o banco regrava o dele
do $$
declare q uuid := (select id from salvo where n = 1);
begin
  update public.quotes set subtotal = 1, total = 1 where id = q;
  set constraints all immediate;
  if (select total from public.quotes where id = q) <> 7.98 then raise exception 'total adulterado foi aceito'; end if;
  -- aprovado nao muda
  update public.quotes set status = 'approved' where id = q;
  update public.quotes set shipping_type = 'fob_pre', shipping_cost = 100 where id = q;
  set constraints all immediate;
  if (select total from public.quotes where id = q) <> 7.98 then raise exception 'aprovado foi recalculado'; end if;
end $$;

-- salvar com menos itens: o cabecalho novo chega antes e nao pode ser comparado com os itens antigos
set constraints all deferred;
do $$
declare q uuid;
begin
  insert into public.quotes (subtotal, total) values (0, 0) returning id into q;
  insert into public.quote_items (quote_id, quantity, unit_price) values (q, 100, 10);
  update public.quotes set subtotal = 10, total = 10 where id = q;
  if (select real_subtotal from public.quotes where id = q) <> 10 then raise exception 'desconto falso ao reduzir itens'; end if;
end $$;

-- desconto em R$ com varios itens: a trava (aqui, 10%) so olha quando todos os itens chegaram
create function pg_temp.trava() returns trigger language plpgsql as $$
begin
  if new.real_discount_percent > 10 then raise exception 'desconto % acima do limite', new.real_discount_percent; end if;
  return new;
end $$;
create trigger trg_quotes_validate before insert or update on public.quotes for each row execute function pg_temp.trava();
do $$
declare q uuid; it uuid;
begin
  insert into public.quotes (subtotal, total, discount_amount) values (2100, 1950, 150) returning id into q;
  insert into public.quote_items (quote_id, quantity, unit_price) values (q, 1, 1000);
  insert into public.quote_items (quote_id, quantity, unit_price, personalization_cost) values (q, 1, 1000, 100) returning id into it;
  insert into public.quote_item_personalizations (quote_item_id, total_cost) values (it, 60), (it, 40);
  set constraints all immediate;
  if (select (subtotal, total, real_discount_percent) from public.quotes where id = q) is distinct from (2100::numeric(10,2), 1950::numeric(10,2), 7.14::numeric(5,2)) then
    raise exception 'desconto em reais com dois itens: valor errado';
  end if;
  -- subtotal inflado no cabecalho nao engana a trava
  begin
    set constraints all deferred;
    insert into public.quotes (subtotal, total, discount_amount) values (99999, 99849, 150) returning id into q;
    insert into public.quote_items (quote_id, quantity, unit_price) values (q, 1, 1000);
    set constraints all immediate;
    raise exception 'desconto acima do limite passou';
  exception when raise_exception then
    if sqlerrm not like 'desconto 15.00 acima%' then raise; end if;
  end;
end $$;

-- as rotinas de calculo nao sao chamaveis pelo app
do $$ begin
  if has_function_privilege('authenticated', 'public.fn_quote_recalcular_totais(uuid)', 'execute')
     or has_function_privilege('anon', 'public.fn_quote_somar_itens(uuid,numeric)', 'execute') then
    raise exception 'rotina interna exposta';
  end if;
end $$;
