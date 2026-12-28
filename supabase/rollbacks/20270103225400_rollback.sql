-- Rollback de 20270103225400_destaque_automatico.sql
-- Desliga a rotina e devolve os selos da carga antiga, com o prazo que tinham. As escolhas feitas na tela ficam na tabela.
select cron.alter_job(jobid, active := false) from cron.job where jobname = 'escolher-destaques';
drop trigger if exists trg_products_selo_pela_tela on public.products;
drop function if exists public.fn_products_selo_pela_tela();
drop function if exists public.fn_escolher_destaques(integer, integer, integer);
select set_config('app.bulk_import_mode', 'true', true);
update public.products p set is_featured = false, is_featured_expires_at = null
 where p.is_featured and not exists (select 1 from ops.destaques_antes_do_automatico a where a.product_id = p.id);
update public.products p set is_featured = true, is_featured_expires_at = a.is_featured_expires_at
  from ops.destaques_antes_do_automatico a
 where a.product_id = p.id and (p.is_featured is not true or p.is_featured_expires_at is distinct from a.is_featured_expires_at);
