-- Suite 2x2 de isolamento (P1 - linha 48 do anexo A da auditoria de 2026-11-28)
--
-- Prova, contra o banco real, que dois usuarios em duas organizacoes nao se veem
-- nem se alteram em: favoritos, preferencias, preferencias de notificacao,
-- notificacoes e vinculos de organizacao.
--
-- Como rodar (nada persiste: o arquivo abre BEGIN e fecha com ROLLBACK):
--   psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f tests/sql/isolamento-2x2.sql
--
-- Cada cenario grava uma linha em _chk; no fim o script lista tudo e levanta
-- excecao se qualquer (obtido <> esperado). Saida verde termina com
-- "NOTICE: SUITE 2x2 OK: N cenarios".
--
-- Nota de fixture: `on_auth_user_created` (trigger em auth.users) adiciona todo
-- usuario novo a organizacao padrao. Por isso os cenarios de organizacao comparam
-- por `organization_id` das orgs sinteticas, e nao o total de vinculos.
--
begin;

-- Suite 2x2 de isolamento: dois usuarios x duas organizacoes.
-- Roda inteira em transacao: nada persiste (fecha com ROLLBACK).
create temporary table _chk(
  ordem int, cenario text, obtido bigint, esperado bigint
) on commit drop;
grant select, insert on _chk to authenticated;

-- 1) fixture: 2 usuarios, 2 organizacoes
insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa', 'iso2x2-a@example.test', '{"provider":"email"}'::jsonb, '{}'::jsonb, now(), now()),
  ('bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb', 'iso2x2-b@example.test', '{"provider":"email"}'::jsonb, '{}'::jsonb, now(), now());

insert into public.organizations (id, name, slug, is_active)
values
  ('cccccccc-3333-4333-8333-cccccccccccc', 'Iso2x2 Org A', 'iso2x2-org-a', true),
  ('dddddddd-4444-4444-8444-dddddddddddd', 'Iso2x2 Org B', 'iso2x2-org-b', true),
  ('eeeeeeee-5555-4555-8555-eeeeeeeeeeee', 'Iso2x2 Org C', 'iso2x2-org-c', true);

insert into public.user_organizations (user_id, organization_id, role)
values
  ('aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa', 'cccccccc-3333-4333-8333-cccccccccccc', 'member'),
  ('bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb', 'dddddddd-4444-4444-8444-dddddddddddd', 'member'),
  ('bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb', 'eeeeeeee-5555-4555-8555-eeeeeeeeeeee', 'member');

-- 2) seeds pessoais (um de cada por usuario)
insert into public.user_preferences (user_id, comparison_weights)
values
  ('aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa', '{"iso":"A"}'::jsonb),
  ('bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb', '{"iso":"B"}'::jsonb);

insert into public.user_notification_preferences (user_id, category, in_app_enabled, push_enabled)
values
  ('aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa', 'iso2x2', true, false),
  ('bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb', 'iso2x2', false, true);

insert into public.user_favorites (user_id, product_id, notes)
select 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa', p.id, 'fav de A'
  from public.products p limit 1;
insert into public.user_favorites (user_id, product_id, notes)
select 'bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb', p.id, 'fav de B'
  from public.products p limit 1;

insert into public.workspace_notifications (user_id, title, message, type)
values
  ('aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa', 'iso2x2 A', 'notificacao de A', 'info'),
  ('bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb', 'iso2x2 B', 'notificacao de B', 'info');

-- 3) como usuario A
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa","role":"authenticated"}', true);

insert into _chk select 1, 'A ve so o proprio favorito',
  (select count(*) from public.user_favorites where user_id = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa'), 1;
insert into _chk select 2, 'A nao ve favorito de B',
  (select count(*) from public.user_favorites where user_id = 'bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb'), 0;
insert into _chk select 3, 'A ve so a propria preferencia',
  (select count(*) from public.user_preferences), 1;
insert into _chk select 4, 'A ve so a propria preferencia de notificacao',
  (select count(*) from public.user_notification_preferences), 1;
insert into _chk select 5, 'A ve so a propria notificacao',
  (select count(*) from public.workspace_notifications), 1;
insert into _chk select 6, 'A nao ve vinculo de B na org B',
  (select count(*) from public.user_organizations where organization_id = 'dddddddd-4444-4444-8444-dddddddddddd'), 0;
insert into _chk select 6, 'A nao ve vinculo de B na org C',
  (select count(*) from public.user_organizations where organization_id = 'eeeeeeee-5555-4555-8555-eeeeeeeeeeee'), 0;

with alvo as (
  update public.user_favorites set notes = 'invasao' 
   where user_id = 'bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb' returning 1
)
insert into _chk select 7, 'A nao altera favorito de B', (select count(*) from alvo), 0;

with alvo as (
  delete from public.workspace_notifications 
   where user_id = 'bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb' returning 1
)
insert into _chk select 8, 'A nao apaga notificacao de B', (select count(*) from alvo), 0;

reset role;

-- 4) como usuario B
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb","role":"authenticated"}', true);

insert into _chk select 9, 'B ve so o proprio favorito', (select count(*) from public.user_favorites), 1;
insert into _chk select 10, 'B ve so a propria preferencia', (select count(*) from public.user_preferences), 1;
insert into _chk select 11, 'B ve so a propria notificacao', (select count(*) from public.workspace_notifications), 1;
insert into _chk select 12, 'B ve o proprio vinculo na org B',
  (select count(*) from public.user_organizations
    where organization_id = 'dddddddd-4444-4444-8444-dddddddddddd'
      and user_id = 'bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb'), 1;
insert into _chk select 12, 'B nao ve vinculo de A na org A',
  (select count(*) from public.user_organizations where organization_id = 'cccccccc-3333-4333-8333-cccccccccccc' and user_id = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa'), 0;

with alvo as (
  update public.user_preferences set comparison_weights = '{"iso":"invasao"}'::jsonb
   where user_id = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa' returning 1
)
insert into _chk select 13, 'B nao altera preferencia de A', (select count(*) from alvo), 0;

reset role;

-- 5) veredito
\pset pager off
select ordem, cenario, obtido, esperado, (obtido = esperado) as ok from _chk order by ordem;

do $$
declare falhas text;
begin
  if exists (select 1 from _chk where not (obtido = esperado)) then
    select string_agg(cenario || ' (obtido ' || obtido || ', esperado ' || esperado || ')', '; ')
      into falhas from _chk where not (obtido = esperado);
    raise exception 'SUITE 2x2 FALHOU: %', falhas;
  end if;
  raise notice 'SUITE 2x2 OK: % cenarios', (select count(*) from _chk);
end $$;

rollback;
