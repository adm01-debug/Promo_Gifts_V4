-- E223 (31/12/2026): foto dos dados que a 20270103100000 muda, para o desfazer
-- (supabase/rollbacks/20270103100000_rollback.sql) restaurar exatamente o que existia.
--
-- Contexto: a 20270103100000 ja esta no baseline 20270102145000 (hash no manifesto)
-- e o seu arquivo nao pode ser editado (Gate E40). A foto precisa rodar ANTES dela,
-- entao esta migration fica entre o baseline e a 20270103100000 (versao 20270103095000).
--
-- Nesta altura `seller_discount_limits` ainda NAO tem a coluna `uses_default` (ela
-- nasce na 20270103100000). A foto guarda o que existia: max_discount_percent,
-- approval_required_above e o texto de notes (para o desfazer reconhecer cada caso).
-- Nada e apagado. A tabela de apoio e preenchida com a foto do que havia antes
-- da mudanca e so o rollback le.

-- ---------------------------------------------------------------------------
-- Foto do estado anterior (tabela imutavel, so o servidor enxerga)
-- ---------------------------------------------------------------------------

-- soft-delete-exempt: foto imutavel do valor anterior, so o rollback le
create table if not exists public.seller_discount_limits_antes_20270103100000 (
  user_id                     uuid primary key,
  max_discount_percent        numeric,
  approval_required_above_antes numeric,
  notes_antes                 text,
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
-- 1) quem nunca teve valor definido por uma pessoa (0% automatico) passa ao padrao
--    geral: vira uses_default = true e max_discount_percent = 10.
-- 2) quem tem approval_required_above = 10 passa a null.
-- A foto guarda as duas situacoes (a mesma linha pode cair nas duas). O desfazer
-- so restaura a linha cujo valor atual ainda e o que a 20270103100000 gravou.
do $$
begin
  insert into public.seller_discount_limits_antes_20270103100000
    (user_id, max_discount_percent, approval_required_above_antes, notes_antes)
  select l.user_id, l.max_discount_percent, l.approval_required_above, l.notes
    from public.seller_discount_limits l
   where l.max_discount_percent = 0
     and l.notes like 'Limite criado automaticamente quando user virou vendedor (A1-2)%'
  on conflict (user_id) do nothing;

  insert into public.seller_discount_limits_antes_20270103100000
    (user_id, max_discount_percent, approval_required_above_antes, notes_antes)
  select l.user_id, l.max_discount_percent, l.approval_required_above, l.notes
    from public.seller_discount_limits l
   where l.approval_required_above = 10
  on conflict (user_id) do nothing;
end $$;