-- RESGATE Tier 1 da faxina: devolve `notification_templates` de `archive` para `public`.
--
-- Causa: `20260620150000_faxina_tier1_archive_orphan_tables.sql` a moveu para `archive`
-- com base no criterio "0 referencias no repo". Esse criterio ficou obsoleto em
-- 2026-12-11, quando `supabase/functions/send-notification/index.ts:76` passou a ler
-- `.from("notification_templates")` para renderizar `template_code`. A partir daí o
-- caminho de envio por template nasceu inoperante: o PostgREST só expõe `public`, e
-- `archive` nao tem USAGE para authenticated/anon/service_role.
--
-- Medido em producao em 18/12/2026: `archive.notification_templates` tem 7 modelos
-- ativos em PT-BR (quote_approved, new_order, mockup_ready, payment_confirmed,
-- payment_failed, org_invite, user_added_to_org), semeados em 03/01/2026. O dado nao se
-- perdeu; esta parado no schema `archive`.
--
-- Reversivel e idempotente: se a tabela ja estiver em `public`, ou se nao existir em
-- `archive`, o bloco nao faz nada. Rollback: ALTER TABLE public.notification_templates
-- SET SCHEMA archive (desfaz o movimento, nao apaga dado).

do $$
declare
  v_rows bigint;
begin
  if exists (select 1 from information_schema.tables
             where table_schema = 'public' and table_name = 'notification_templates') then
    raise notice 'SKIP notification_templates (ja esta em public)';
    return;
  end if;

  if not exists (select 1 from information_schema.tables
                 where table_schema = 'archive' and table_name = 'notification_templates') then
    raise notice 'SKIP notification_templates (nao existe em archive)';
    return;
  end if;

  execute 'select count(*) from archive.notification_templates' into v_rows;
  execute 'alter table archive.notification_templates set schema public';
  raise notice 'RESTORED archive.notification_templates -> public (% rows)', v_rows;

  insert into archive._cleanup_manifest(object_type, object_name, from_schema, to_schema, rows_at_move, reason, evidence, session)
  values ('table', 'notification_templates', 'archive', 'public', v_rows,
          'resgate: send-notification passou a ler template_code em 2026-12-11',
          jsonb_build_object('phase', 'tier1_restore', 'ref', 'fix-central-dados-arquivadas'),
          'copilot-resgate-2026-12-25');
end $$;

-- Exposicao e permissoes: replicam o estado vigente antes da faxina.
grant usage on schema public to authenticated, anon, service_role;
grant select, insert, update, delete on public.notification_templates to authenticated;
grant select, insert, update, delete on public.notification_templates to service_role;
revoke all on public.notification_templates from anon;

-- RLS: a policy da onda 8 (20260514170928) so vale para supervisor_or_above.
-- Recriada aqui porque o DROP/ALTER de schema da faxina a removeu junto com a tabela.
alter table public.notification_templates enable row level security;

drop policy if exists notification_templates_select on public.notification_templates;
create policy notification_templates_select
on public.notification_templates
for select
to authenticated
using (is_supervisor_or_above((select auth.uid())));

comment on policy notification_templates_select on public.notification_templates is
'Onda 8 (B-3): apenas supervisor_or_above (dev/admin/supervisor/manager) consegue ler templates via API client. service_role bypassa RLS.';

-- PostgREST precisa saber que a tabela mudou de schema para reexpor o recurso.
notify pgrst, 'reload schema';

comment on table public.notification_templates is
'Modelos de notificacao (template_code). Restaurada de archive em 2026-12-25: send-notification a le desde 2026-12-11.';