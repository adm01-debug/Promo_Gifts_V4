-- E223 (31/12/2026): foto dos dados que a 20270103100000 muda, para o desfazer
-- (supabase/rollbacks/20270103100000_rollback.sql) restaurar exatamente o que existia.
--
-- Contexto: a 20270103100000 ja esta no baseline 20270102145000 (hash no manifesto).
-- Editar aquela migration depois da rotacao quebraria o replayed do E40; por isso
-- o delta de dados vive aqui, em versao nova (> 20270102145000), e a
-- 20270103100000 fica identica ao baseline.
--
-- Nada e apagado. A tabela de apoio e preenchida com a foto do que havia antes
-- da mudanca e so o rollback le.

-- ---------------------------------------------------------------------------
-- Foto do estado anterior (tabela imutavel, so o servidor enxerga)
-- ---------------------------------------------------------------------------

-- soft-delete-exempt: foto imutavel do valor anterior, so o rollback le
create table if not exists public.seller_discount_limits_antes_20270103100000 (
  user_id                     uuid primary key,
  max_discount_percent        numeric,
  uses_default_antes          boolean,
  approval_required_above_antes numeric,
  padrao_gravado              numeric,
  alterado_em                 timestamptz not null default now()
);
comment on table public.seller_discount_limits_antes_20270103100000 is
  'E223 (31/12/2026): foto de seller_discount_limits ANTES de 20270103100000 mudar os dados. So o rollback le. Nenhuma linha e apagada.';

-- so o servidor enxerga: e tabela de apoio do desfazer, nao de tela
revoke all on table public.seller_discount_limits_antes_20270103100000 from public, anon, authenticated;
alter table public.seller_discount_limits_antes_20270103100000 enable row level security;

-- ---------------------------------------------------------------------------
-- Foto das linhas que a 20270103100000 vai mudar (antes do UPDATE dela)
-- ---------------------------------------------------------------------------

-- so quando a tabela de parametros ja existe (o desfazer pode ter removido e
-- ela volta no bloco 6 do rollback). O desconto de quem nao segue padrao e excecao.
do $$
declare
  v_padrao numeric := 0;
begin
  if to_regclass('public.quote_commercial_rules') is not null then
    select r.default_discount_percent into v_padrao
      from public.quote_commercial_rules r limit 1;
    v_padrao := coalesce(v_padrao, 0);
  end if;

  insert into public.seller_discount_limits_antes_20270103100000
    (user_id, max_discount_percent, uses_default_antes, approval_required_above_antes, padrao_gravado)
  select l.user_id, l.max_discount_percent, l.uses_default, l.approval_required_above, v_padrao
    from public.seller_discount_limits l
   where not l.uses_default
     and l.max_discount_percent = 0
     and l.notes like 'Limite criado automaticamente quando user virou vendedor (A1-2)%'
  on conflict (user_id) do nothing;
end $$;

-- guarda quem so cai na segunda regra (teto de aprovacao gravado como 10)
do $$
declare
  v_padrao numeric := 0;
begin
  if to_regclass('public.quote_commercial_rules') is not null then
    select r.default_discount_percent into v_padrao
      from public.quote_commercial_rules r limit 1;
    v_padrao := coalesce(v_padrao, 0);
  end if;

  insert into public.seller_discount_limits_antes_20270103100000
    (user_id, max_discount_percent, uses_default_antes, approval_required_above_antes, padrao_gravado)
  select l.user_id, l.max_discount_percent, l.uses_default, l.approval_required_above, v_padrao
    from public.seller_discount_limits l
   where l.approval_required_above = 10
  on conflict (user_id) do nothing;
end $$;
