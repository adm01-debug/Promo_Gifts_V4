-- E742: o administrador escolhe e ordena os kits em destaque da vitrine.
-- Gravacao so pela funcao (lista inteira numa transacao); a tabela e so leitura pela API.
create table if not exists public.kit_template_featured (
  template_id uuid primary key references public.kit_templates(id) on delete cascade,
  position integer not null unique check (position > 0),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);

alter table public.kit_template_featured enable row level security;
revoke all on public.kit_template_featured from public, anon, authenticated;
grant select on public.kit_template_featured to authenticated;

drop policy if exists kit_template_featured_select on public.kit_template_featured;
create policy kit_template_featured_select on public.kit_template_featured
  for select to authenticated using (true);

-- p_expected_ids = lista que a tela leu. Se o banco mudou desde entao, recusa (PT409).
create or replace function public.set_kit_templates_featured(
  p_template_ids uuid[],
  p_expected_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_current uuid[];
  v_new uuid[];
begin
  if auth.uid() is null or not public.is_coord_or_above(auth.uid()) then
    raise exception 'Apenas administrador altera os kits em destaque' using errcode = '42501';
  end if;
  if p_template_ids is null or p_expected_ids is null
     or array_position(p_template_ids, null) is not null then
    raise exception 'Lista de kits invalida' using errcode = '22004';
  end if;

  perform pg_advisory_xact_lock(hashtext('public.kit_template_featured'));

  select coalesce(array_agg(f.template_id order by f.position), '{}')
    into v_current from public.kit_template_featured f;
  select coalesce(array_agg(u.id order by u.ord), '{}')
    into v_new
    from (select id, min(ord) as ord
            from unnest(p_template_ids) with ordinality as t(id, ord)
           group by id) u;

  -- Repeticao do mesmo salvar (clique duplo): ja esta gravado.
  if v_current = v_new then
    return;
  end if;
  if v_current <> p_expected_ids then
    raise exception 'A lista de destaques mudou. Recarregue antes de salvar'
      using errcode = 'PT409';
  end if;

  delete from public.kit_template_featured where true;
  insert into public.kit_template_featured (template_id, position, created_by)
  select n.id, n.ord, auth.uid() from unnest(v_new) with ordinality as n(id, ord);
end;
$$;

revoke all on function public.set_kit_templates_featured(uuid[], uuid[]) from public, anon;
grant execute on function public.set_kit_templates_featured(uuid[], uuid[]) to authenticated;
