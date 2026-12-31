-- Gestao com segundo fator cadastrado so altera acesso, credencial, regra comercial e desconto com a sessao confirmada.
--
-- Rollback: supabase/rollbacks/20270103211000_rollback.sql
--
-- O site ja exige isso nas telas de administracao; aqui o servidor passa a exigir tambem de quem grava por fora delas.
-- Ninguem fica trancado: entrar, ler e cadastrar o fator nao dependem desta regra, e quem ainda nao cadastrou continua
-- operando enquanto estiver em mfa_exemptions. A excecao deixa de valer sozinha quando a pessoa cadastra o fator.
-- Vale para dev, admin, manager, supervisor e coordenador. Vendedor, servidor e rotina agendada: sem mudanca.
-- E gatilho por comando, e nao regra de linha: vale tambem dentro das rotinas do banco e responde com mensagem clara.
-- Tabela da lista que ainda nao existe e ignorada; reaplicar depois inclui. Nao muda dado de negocio. Reaplicavel.

create or replace function public.require_mfa_for_role()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select auth.uid() is null
      or coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      or not exists (select 1 from public.user_roles r
                      where r.user_id = auth.uid()
                        and r.role::text in ('dev', 'admin', 'manager', 'supervisor', 'coordenador'))
      or (exists (select 1 from public.mfa_exemptions e where e.user_id = auth.uid())
          and not exists (select 1 from auth.mfa_factors f
                           where f.user_id = auth.uid() and f.status::text = 'verified'));
$$;
revoke all on function public.require_mfa_for_role() from public, anon;
grant execute on function public.require_mfa_for_role() to authenticated, service_role;
comment on function public.require_mfa_for_role() is
  'A sessao pode fazer acao sensivel? Segundo fator confirmado, papel que nao o exige, ou excecao de quem ainda nao cadastrou.';

insert into public.mfa_exemptions (user_id, reason)
select distinct r.user_id, 'Semeado na 20270103211000: papel de gestao sem segundo fator cadastrado neste dia'
  from public.user_roles r
 where r.role::text in ('dev', 'admin', 'manager', 'supervisor', 'coordenador')
   and not exists (select 1 from auth.mfa_factors f where f.user_id = r.user_id and f.status::text = 'verified')
on conflict (user_id) do nothing;

create or replace function public.fn_exige_segundo_fator()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if not public.require_mfa_for_role() then
    raise exception 'Confirme o segundo fator para continuar.' using errcode = '42501', hint = 'segundo_fator';
  end if;
  return null;
end;
$$;
revoke all on function public.fn_exige_segundo_fator() from public, anon, authenticated;

do $$
declare
  v_tabela text;
begin
  foreach v_tabela in array array[
    'user_roles', 'roles', 'role_permissions', 'permissions', 'mfa_exemptions', 'mcp_full_grantors',
    'integration_credentials', 'external_connections', 'outbound_webhooks', 'inbound_webhook_endpoints',
    'evento_destinos', 'security_settings', 'access_security_settings', 'ip_whitelist', 'ip_access_control',
    'city_whitelist', 'system_settings', 'admin_settings', 'ai_providers', 'seller_discount_limits',
    'quote_commercial_rules', 'freight_settings', 'tabela_preco_gravacao_oficial',
    'tabela_preco_gravacao_oficial_faixa'
  ] loop
    if to_regclass('public.' || v_tabela) is not null then
      execute format('drop trigger if exists trg_segundo_fator on public.%I', v_tabela);
      execute format('create trigger trg_segundo_fator before insert or update or delete on public.%I '
                     'for each statement execute function public.fn_exige_segundo_fator()', v_tabela);
    end if;
  end loop;
end $$;

-- na aprovacao de desconto, so a decisao: o vendedor continua pedindo como antes
drop trigger if exists trg_segundo_fator on public.discount_approval_requests;
create trigger trg_segundo_fator before update of status on public.discount_approval_requests
  for each statement execute function public.fn_exige_segundo_fator();
