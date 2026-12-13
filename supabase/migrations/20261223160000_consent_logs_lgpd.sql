-- =============================================================================
-- consent_logs ? registro de aceite de Termos de Uso e Politica de Privacidade (LGPD).
--
-- Item P1 da revalidacao 2026-12-05 (anexo A, linha 37 "Tabela consent_logs (LGPD)",
-- `nao_iniciado - codigo`): nao havia registro de quem aceitou os termos, quando, nem em
-- qual versao. As paginas existem (`/termos` e `/privacidade`, `src/pages/auth/TermsPage.tsx`
-- e `PrivacyPage.tsx`, ambas datadas de 16/05/2026) e nunca houve coleta de aceite.
--
-- Estrutura:
--   user_id     dono do aceite (auth.users, cascade no delete).
--   kind        'terms' | 'privacy' | 'marketing'.
--   version     versao aceita, no formato AAAA-MM-DD (mesma data do rodape das paginas).
--   accepted_at quando o aceite aconteceu.
--   ip_address / user_agent  contexto do aceite; nulos quando o chamador nao informa.
--
-- Imutabilidade: e um log de prova, entao nao ha policy de UPDATE nem DELETE. O unico
-- caminho de escrita e INSERT do proprio usuario; o indice unico (user_id, kind, version)
-- torna o aceite idempotente (reaceite da mesma versao nao duplica linha).
--
-- Quem le: o dono, e supervisor ou acima (auditoria/compliance). anon nao tem grant algum.
--
-- Rollback: supabase/rollbacks/20261223160000_rollback.sql
-- =============================================================================

-- 2026-12-13: a 20261214120000 (PR paralela) ja criou public.consent_logs com
-- (granted, source, created_at) e sem accepted_at; o app le as duas formas
-- (src/lib/legal/consent.ts -> accepted_at; src/services/consentService.ts -> granted/created_at).
-- Compatibiliza sem remover coluna de ninguem antes do create table (que vira no-op).
do $compat$
begin
  if to_regclass('public.consent_logs') is not null then
    alter table public.consent_logs add column if not exists accepted_at timestamptz not null default now();
  end if;
end
$compat$;

create table if not exists public.consent_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  version text not null,
  accepted_at timestamptz not null default now(),
  ip_address inet,
  user_agent text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint consent_logs_kind_check check (kind in ('terms', 'privacy', 'marketing')),
  constraint consent_logs_version_check check (version ~ '^\d{4}-\d{2}-\d{2}$')
);

comment on table public.consent_logs is
  'Aceite de Termos de Uso / Politica de Privacidade (LGPD). Log imutavel: sem policy de UPDATE/DELETE.';

create unique index if not exists consent_logs_user_kind_version_uidx
  on public.consent_logs (user_id, kind, version);

create index if not exists consent_logs_user_kind_accepted_idx
  on public.consent_logs (user_id, kind, accepted_at desc);

alter table public.consent_logs enable row level security;

-- Leitura: o proprio usuario ou supervisor+ (auditoria de compliance).
drop policy if exists consent_logs_select on public.consent_logs;
create policy consent_logs_select
  on public.consent_logs
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_supervisor_or_above((select auth.uid()))
  );

-- Escrita: so o proprio aceite. Sem policy de UPDATE/DELETE (log imutavel).
drop policy if exists consent_logs_insert on public.consent_logs;
create policy consent_logs_insert
  on public.consent_logs
  for insert
  to authenticated
  with check (user_id = (select auth.uid()));

revoke all on public.consent_logs from anon;
grant select, insert on public.consent_logs to authenticated;

-- Verificacao pos-apply:
--   select relrowsecurity from pg_class where oid = 'public.consent_logs'::regclass;      -- t
--   select count(*) from pg_policy where polrelid = 'public.consent_logs'::regclass;      -- 2
--   select has_table_privilege('anon', 'public.consent_logs', 'select');                  -- f