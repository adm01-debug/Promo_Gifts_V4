-- Rollback de 20270103220000_ncm_sugerido.sql
-- A tabela fica: guarda quem decidiu. NCM ja aprovado continua no produto.
select cron.unschedule(jobid) from cron.job where jobname = 'ncm-sugestoes-semanal';
drop function if exists public.fn_decidir_ncm_sugerido(uuid, boolean, text);
drop function if exists public.fn_sugerir_ncm();
