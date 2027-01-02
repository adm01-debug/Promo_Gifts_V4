-- cron.fake: reproduz o minimo do pg_cron (job / job_run_details / schedule / unschedule) para
-- exercitar a logica do monitor sem depender do pg_cron real.
create schema if not exists cron;
create table if not exists cron.job (
  jobid bigserial primary key, jobname text, schedule text not null, command text not null default 'select 1',
  active boolean not null default true, database text default current_database(), username text default current_user);
create table if not exists cron.job_run_details (
  jobid bigint, runid bigserial primary key, status text, return_message text, start_time timestamptz, end_time timestamptz);
create or replace function cron.schedule(p_jobname text, p_schedule text, p_command text)
returns bigint language sql as $$ insert into cron.job (jobname, schedule, command) values (p_jobname, p_schedule, p_command) returning jobid $$;
create or replace function cron.unschedule(p_jobid bigint) returns boolean language sql as $$ delete from cron.job where jobid = p_jobid returning true $$;
grant usage on schema cron to anon, authenticated, postgres, service_role;
grant all on schema cron to postgres, service_role;