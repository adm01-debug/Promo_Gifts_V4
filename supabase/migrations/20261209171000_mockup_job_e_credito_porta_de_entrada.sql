-- 20261209171000_mockup_job_e_credito_porta_de_entrada.sql
--
-- O subsistema de credito do gerador de mockup existe inteiro no banco e nunca
-- teve porta de entrada. Medido em 09/12/2026 no projeto doufsxqlfjyuvxuezpln:
--
--   * `mockup_generation_jobs` tem 4 gatilhos (custo estimado, cobranca de
--     credito, contagem de uso de template, progresso) e nenhum deles nunca
--     rodou;
--   * `mockup_generation_jobs` = 0 linhas, `mockup_templates` = 0,
--     `generated_mockups` = 1 linha (com `job_id` NULL), `mockup_credits` = 4
--     contas e `mockup_credit_transactions` = 4 lancamentos — ou seja, ha
--     conta de credito mas nenhum job jamais existiu;
--   * o app grava direto em `generated_mockups` com `job_id` NULL
--     (src/hooks/mockup/mockupGenerationService.ts), entao nenhum dos gatilhos
--     roda e o custo de IA do mockup nao e medido em lugar nenhum;
--   * `reset_mockup_credit_limits()` existe em producao sem cron e sem
--     chamador, logo `current_day_spent` / `current_month_spent` nunca
--     voltariam a zero;
--   * `charge_mockup_credits_for_job()` so verifica `balance` — `daily_limit`
--     e `monthly_limit` sao decorativos;
--   * nenhuma das tabelas tem UI: so `src/integrations/supabase/types.ts` as
--     cita (mockup_drafts e mockup_prompt_configs tem tela, o resto nao).
--
-- Esta migration liga a medicao sem ligar a cobranca:
--
--   1. `fn_mockup_credits_ensure_account` cria a conta de credito sob demanda,
--      com saldo 0 e limites padrao, para a cobranca nunca estourar por falta
--      de conta;
--   2. `charge_mockup_credits_for_job` passa a respeitar `daily_limit` e
--      `monthly_limit`;
--   3. `fn_generated_mockups_ensure_job` (BEFORE INSERT em
--      `generated_mockups`) cria o job que faltava quando `job_id` vem NULL:
--      1 mockup = 1 job, com custo estimado calculado pelo gatilho que ja
--      existia. O job nasce em `pending` e o gatilho de progresso o fecha em
--      `completed` na mesma transacao, entao `charge_mockup_credits_for_job`
--      (que so age quando o status vira `processing`) NAO cobra nada: a
--      cobranca continua desligada ate o dono decidir o preco. A funcao e
--      fail-open: qualquer erro vira WARNING e o mockup e gravado sem job.
--   4. RPCs de administracao para o painel (`fn_admin_mockup_credits_*`);
--   5. cron diario do reset dos limites, as 03:44 UTC — minuto livre no
--      inventario de 149 jobs de producao (03:07 ja e do
--      `expire-product-novelties`).
--
-- DEPOIS DO APPLY (acao do dono, nesta ordem):
--   a) `db-apply-migration.yml` aplica este arquivo e o recibo entra em
--      `supabase/MIGRATIONS_SYNC_LOG.md` (`scripts/append-migration-receipt.mjs`);
--   b) o novo job `mockup-credits-reset-diario` deixa o
--      `scripts/check-cron-drift.mjs` vermelho ("+ ADICIONADO sem migration")
--      ate o baseline girar, porque o snapshot
--      `supabase/baseline/<B>_cron_jobs.json` e GERADO do banco vivo pelo
--      `schema-snapshot-export.yml` — nao se escreve a mao (precedente: PR
--      #4482). Rode o `schema-snapshot-export.yml` por workflow_dispatch com
--      `force_rotate: true` (o proprio drift-gate do workflow barra a rotacao
--      enquanto o drift existir) e faca o merge da PR do snapshot.
--      Conferido em 09/12/2026: baseline 20261208120000 e `cron.job` estao
--      iguais byte a byte (149 jobs, md5 97343329736c18f02f2c34011098d6c8),
--      logo o unico drift depois do apply sera este job.
--
-- Nao mexe em nenhum arquivo de `src/hooks/mockup/` nem
-- `src/components/mockup/`: as PRs abertas #4700, #4662, #4493, #4638, #4635,
-- #4788, #4642 e #4566 estao nesses arquivos (regra 3 do AGENTS.md).

-- ---------------------------------------------------------------------------
-- 1. conta de credito sob demanda
-- ---------------------------------------------------------------------------
create or replace function public.fn_mockup_credits_ensure_account(p_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
DECLARE
  v_id uuid;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT id INTO v_id FROM public.mockup_credits WHERE user_id = p_user_id;
  IF v_id IS NOT NULL THEN
    RETURN v_id;
  END IF;

  INSERT INTO public.mockup_credits (
    user_id, balance, daily_limit, monthly_limit,
    current_day_spent, current_month_spent,
    lifetime_earned, lifetime_spent,
    last_reset_day, last_reset_month
  ) VALUES (
    p_user_id, 0.00, 25.00, 300.00,
    0.00, 0.00,
    0.00, 0.00,
    CURRENT_DATE, date_trunc('month', CURRENT_DATE)::date
  )
  ON CONFLICT (user_id) DO NOTHING
  RETURNING id INTO v_id;

  IF v_id IS NULL THEN
    SELECT id INTO v_id FROM public.mockup_credits WHERE user_id = p_user_id;
  END IF;

  RETURN v_id;
END;
$function$;

comment on function public.fn_mockup_credits_ensure_account(uuid) is
  'Garante a conta de credito de mockup do usuario (saldo 0, limite diario 25 e mensal 300). Chamada pela cobranca e pelas RPCs de administracao para que nada estoure por falta de conta.';

-- ---------------------------------------------------------------------------
-- 2. os limites deixam de ser decorativos
-- ---------------------------------------------------------------------------
create or replace function public.charge_mockup_credits_for_job()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
DECLARE
  v_balance   numeric(10,2);
  v_credit_id uuid;
  v_dia       numeric(10,2);
  v_mes       numeric(10,2);
  v_lim_dia   numeric(10,2);
  v_lim_mes   numeric(10,2);
BEGIN
  IF NEW.status = 'processing' AND (OLD.status IS NULL OR OLD.status != 'processing') THEN
    PERFORM public.fn_mockup_credits_ensure_account(NEW.user_id);

    SELECT id, balance, current_day_spent, current_month_spent, daily_limit, monthly_limit
      INTO v_credit_id, v_balance, v_dia, v_mes, v_lim_dia, v_lim_mes
    FROM public.mockup_credits
    WHERE user_id = NEW.user_id
    FOR UPDATE;

    IF v_credit_id IS NULL THEN
      RAISE EXCEPTION 'Conta de créditos não encontrada pro user %', NEW.user_id;
    END IF;

    IF v_balance < NEW.estimated_cost THEN
      RAISE EXCEPTION 'Saldo insuficiente: necessário R$ %, disponível R$ %',
        NEW.estimated_cost, v_balance;
    END IF;

    -- Limites de gasto (antes nao eram verificados em lugar nenhum).
    IF v_lim_dia IS NOT NULL AND v_lim_dia > 0
       AND COALESCE(v_dia, 0) + NEW.estimated_cost > v_lim_dia THEN
      RAISE EXCEPTION 'Limite diário de R$ % estourado: já gastou R$ % hoje e o job custa R$ %',
        v_lim_dia, COALESCE(v_dia, 0), NEW.estimated_cost;
    END IF;

    IF v_lim_mes IS NOT NULL AND v_lim_mes > 0
       AND COALESCE(v_mes, 0) + NEW.estimated_cost > v_lim_mes THEN
      RAISE EXCEPTION 'Limite mensal de R$ % estourado: já gastou R$ % no mês e o job custa R$ %',
        v_lim_mes, COALESCE(v_mes, 0), NEW.estimated_cost;
    END IF;

    UPDATE public.mockup_credits SET
      balance             = balance - NEW.estimated_cost,
      lifetime_spent      = lifetime_spent + NEW.estimated_cost,
      current_month_spent = current_month_spent + NEW.estimated_cost,
      current_day_spent   = current_day_spent + NEW.estimated_cost
    WHERE user_id = NEW.user_id;

    INSERT INTO public.mockup_credit_transactions (
      user_id, credit_account_id, type, amount, balance_before, balance_after, job_id, description
    ) VALUES (
      NEW.user_id, v_credit_id, 'charge', NEW.estimated_cost, v_balance,
      v_balance - NEW.estimated_cost, NEW.id,
      format('Geração de %s mockups - Job %s', NEW.total_mockups, NEW.id)
    );
  END IF;
  RETURN NEW;
END;
$function$;

comment on function public.charge_mockup_credits_for_job() is
  'Cobra o credito do job quando ele entra em processing: garante a conta, valida saldo e agora tambem daily_limit e monthly_limit, debita e registra a transacao.';

-- ---------------------------------------------------------------------------
-- 3. o produtor que faltava: 1 mockup gerado = 1 job medido
-- ---------------------------------------------------------------------------
create or replace function public.fn_generated_mockups_ensure_job()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
DECLARE
  v_job_id      uuid;
  v_technique   uuid;
  v_cor         jsonb;
  v_area        jsonb;
BEGIN
  IF NEW.job_id IS NOT NULL OR NEW.user_id IS NULL THEN
    RETURN NEW;
  END IF;

  BEGIN
    -- `generated_mockups.technique_id` as vezes carrega um id de tabela de
    -- preco (ver comentario em mockupGenerationService.ts); o job tem FK para
    -- personalization_techniques, entao so aproveita o id se ele existir la.
    SELECT pt.id INTO v_technique
    FROM public.personalization_techniques pt
    WHERE pt.id = NEW.technique_id;

    v_cor := jsonb_build_array(
      jsonb_strip_nulls(jsonb_build_object(
        'name', NULLIF(NEW.product_color_name, ''),
        'hex',  NULLIF(NEW.product_color_hex, '')
      ))
    );

    v_area := jsonb_build_array(
      COALESCE(
        NULLIF(NEW.area_config, '{}'::jsonb),
        jsonb_strip_nulls(jsonb_build_object('name', NULLIF(NEW.area_name, '')))
      )
    );

    INSERT INTO public.mockup_generation_jobs (
      user_id, product_id, product_name, product_sku,
      technique_id, technique_name,
      logo_url, product_colors, colors_count,
      areas_config, art_colors_count,
      ai_model, status, total_mockups
    ) VALUES (
      NEW.user_id,
      NEW.product_id,
      COALESCE(NULLIF(NEW.product_name, ''), 'Produto sem nome'),
      NULLIF(NEW.product_sku, ''),
      v_technique,
      COALESCE(NULLIF(NEW.technique_name, ''), 'Tecnica nao informada'),
      COALESCE(NEW.logo_url, ''),
      v_cor,
      1,
      v_area,
      1,
      CASE WHEN NEW.ai_model_used = 'standard' THEN 'standard' ELSE 'pro' END,
      'pending',
      1
    )
    RETURNING id INTO v_job_id;

    NEW.job_id := v_job_id;
  EXCEPTION WHEN OTHERS THEN
    -- Medicao nunca pode derrubar a geracao do mockup.
    RAISE WARNING 'fn_generated_mockups_ensure_job: job nao criado para o mockup de % (%): %',
      NEW.user_id, COALESCE(NEW.product_sku, '-'), SQLERRM;
  END;

  RETURN NEW;
END;
$function$;

comment on function public.fn_generated_mockups_ensure_job() is
  'Cria o mockup_generation_jobs que o app nunca criou quando generated_mockups.job_id vem NULL: 1 mockup = 1 job em pending, para o custo estimado e a contagem de uso de template passarem a existir. Fail-open: erro vira WARNING e o mockup e gravado sem job.';

drop trigger if exists trg_gm_ensure_job on public.generated_mockups;
create trigger trg_gm_ensure_job
before insert on public.generated_mockups
for each row
execute function public.fn_generated_mockups_ensure_job();

-- ---------------------------------------------------------------------------
-- 4. RPCs do painel de administracao
-- ---------------------------------------------------------------------------
create or replace function public.fn_admin_mockup_credits_painel(_limit integer default 100)
returns table (
  user_id uuid,
  email text,
  balance numeric,
  daily_limit numeric,
  monthly_limit numeric,
  current_day_spent numeric,
  current_month_spent numeric,
  last_reset_day date,
  last_reset_month date,
  lifetime_earned numeric,
  lifetime_spent numeric,
  jobs_total bigint,
  jobs_custo_estimado numeric,
  ultimo_job timestamptz
)
language plpgsql
security definer
set search_path to 'public'
as $function$
DECLARE
  v_limit integer := LEAST(GREATEST(COALESCE(_limit, 100), 1), 500);
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Autenticacao obrigatoria.' USING ERRCODE = '42501';
  END IF;

  IF NOT public.is_admin_or_above(auth.uid()) THEN
    RAISE EXCEPTION 'Acesso restrito a administradores.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    mc.user_id,
    u.email::text,
    mc.balance,
    mc.daily_limit,
    mc.monthly_limit,
    mc.current_day_spent,
    mc.current_month_spent,
    mc.last_reset_day,
    mc.last_reset_month,
    mc.lifetime_earned,
    mc.lifetime_spent,
    COALESCE(j.total, 0)::bigint,
    COALESCE(j.custo, 0)::numeric,
    j.ultimo
  FROM public.mockup_credits mc
  LEFT JOIN auth.users u ON u.id = mc.user_id
  LEFT JOIN (
    SELECT user_id, count(*) AS total, sum(COALESCE(estimated_cost, 0)) AS custo, max(created_at) AS ultimo
    FROM public.mockup_generation_jobs
    GROUP BY user_id
  ) j ON j.user_id = mc.user_id
  ORDER BY mc.current_month_spent DESC NULLS LAST, u.email
  LIMIT v_limit;
END;
$function$;

create or replace function public.fn_admin_mockup_credits_ajustar(
  p_user_id uuid,
  p_delta numeric,
  p_motivo text default NULL
)
returns numeric
language plpgsql
security definer
set search_path to 'public'
as $function$
DECLARE
  v_credit_id uuid;
  v_antes     numeric(10,2);
  v_depois    numeric(10,2);
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Autenticacao obrigatoria.' USING ERRCODE = '42501';
  END IF;

  IF NOT public.is_admin_or_above(auth.uid()) THEN
    RAISE EXCEPTION 'Acesso restrito a administradores.' USING ERRCODE = '42501';
  END IF;

  IF p_user_id IS NULL OR COALESCE(p_delta, 0) = 0 THEN
    RAISE EXCEPTION 'Informe o usuario e um valor diferente de zero.' USING ERRCODE = '22023';
  END IF;

  v_credit_id := public.fn_mockup_credits_ensure_account(p_user_id);

  SELECT balance INTO v_antes FROM public.mockup_credits WHERE id = v_credit_id FOR UPDATE;

  IF v_antes + p_delta < 0 THEN
    RAISE EXCEPTION 'Ajuste deixaria o saldo negativo: saldo R$ %, ajuste R$ %.', v_antes, p_delta
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.mockup_credits
  SET balance        = balance + p_delta,
      lifetime_earned = lifetime_earned + GREATEST(p_delta, 0)
  WHERE id = v_credit_id
  RETURNING balance INTO v_depois;

  INSERT INTO public.mockup_credit_transactions (
    user_id, credit_account_id, type, amount, balance_before, balance_after, description
  ) VALUES (
    p_user_id, v_credit_id,
    CASE WHEN p_delta > 0 THEN 'grant' ELSE 'charge' END,
    abs(p_delta), v_antes, v_depois,
    COALESCE(NULLIF(btrim(p_motivo), ''), 'Ajuste manual pelo painel de creditos de mockup')
  );

  RETURN v_depois;
END;
$function$;

create or replace function public.fn_admin_mockup_credits_definir_limites(
  p_user_id uuid,
  p_daily_limit numeric,
  p_monthly_limit numeric
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Autenticacao obrigatoria.' USING ERRCODE = '42501';
  END IF;

  IF NOT public.is_admin_or_above(auth.uid()) THEN
    RAISE EXCEPTION 'Acesso restrito a administradores.' USING ERRCODE = '42501';
  END IF;

  IF COALESCE(p_daily_limit, 0) < 0 OR COALESCE(p_monthly_limit, 0) < 0 THEN
    RAISE EXCEPTION 'Limite nao pode ser negativo.' USING ERRCODE = '22023';
  END IF;

  PERFORM public.fn_mockup_credits_ensure_account(p_user_id);

  UPDATE public.mockup_credits
  SET daily_limit   = p_daily_limit,
      monthly_limit = p_monthly_limit
  WHERE user_id = p_user_id;
END;
$function$;

create or replace function public.fn_admin_mockup_credits_resetar()
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
DECLARE
  v_afetados integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Autenticacao obrigatoria.' USING ERRCODE = '42501';
  END IF;

  IF NOT public.is_admin_or_above(auth.uid()) THEN
    RAISE EXCEPTION 'Acesso restrito a administradores.' USING ERRCODE = '42501';
  END IF;

  SELECT count(*)::integer INTO v_afetados
  FROM public.mockup_credits
  WHERE last_reset_day IS NULL OR last_reset_day < CURRENT_DATE
     OR last_reset_month IS NULL OR last_reset_month < date_trunc('month', CURRENT_DATE)::date;

  PERFORM public.reset_mockup_credit_limits();

  RETURN v_afetados;
END;
$function$;

-- Hardening: PUBLIC perde o EXECUTE padrao e `anon` e revogado nominalmente
-- (scripts/check-security-definer-hardening.mjs exige o revoke explicito; anon
-- herdaria de PUBLIC, mas deixar os dois no arquivo torna a intencao auditavel).
revoke all on function public.charge_mockup_credits_for_job() from public, anon;
revoke all on function public.fn_generated_mockups_ensure_job() from public, anon;
revoke all on function public.fn_admin_mockup_credits_painel(integer) from public;
revoke all on function public.fn_admin_mockup_credits_ajustar(uuid, numeric, text) from public;
revoke all on function public.fn_admin_mockup_credits_definir_limites(uuid, numeric, numeric) from public;
revoke all on function public.fn_admin_mockup_credits_resetar() from public;
revoke all on function public.fn_mockup_credits_ensure_account(uuid) from public;

revoke execute on function public.fn_admin_mockup_credits_painel(integer) from anon;
revoke execute on function public.fn_admin_mockup_credits_ajustar(uuid, numeric, text) from anon;
revoke execute on function public.fn_admin_mockup_credits_definir_limites(uuid, numeric, numeric) from anon;
revoke execute on function public.fn_admin_mockup_credits_resetar() from anon;
revoke execute on function public.fn_mockup_credits_ensure_account(uuid) from anon;

grant execute on function public.fn_admin_mockup_credits_painel(integer) to authenticated, service_role;
grant execute on function public.fn_admin_mockup_credits_ajustar(uuid, numeric, text) to authenticated, service_role;
grant execute on function public.fn_admin_mockup_credits_definir_limites(uuid, numeric, numeric) to authenticated, service_role;
grant execute on function public.fn_admin_mockup_credits_resetar() to authenticated, service_role;
grant execute on function public.fn_mockup_credits_ensure_account(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 5. cron do reset (sem ele os gastos do dia e do mes nunca zeram)
-- ---------------------------------------------------------------------------
select cron.unschedule('mockup-credits-reset-diario')
where exists (select 1 from cron.job where jobname = 'mockup-credits-reset-diario');

select cron.schedule(
  'mockup-credits-reset-diario',
  '44 3 * * *',
  $cmd$select public.reset_mockup_credit_limits();$cmd$
);
