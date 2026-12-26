-- artefatos do harness, rodada 2: colunas reais de auth.users e funcoes do vault
alter table auth.users add column if not exists instance_id uuid;
alter table auth.users add column if not exists confirmation_token text;
alter table auth.users add column if not exists recovery_token text;
alter table auth.users add column if not exists email_change text;
alter table auth.users add column if not exists email_change_token_new text;
alter table auth.users add column if not exists phone_confirmed_at timestamptz;
alter table auth.users add column if not exists confirmed_at timestamptz;
alter table auth.users add column if not exists invited_at timestamptz;
alter table auth.users add column if not exists is_anonymous boolean default false;
alter table auth.users add column if not exists is_super_admin boolean default false;
alter table auth.users add column if not exists confirmation_sent_at timestamptz;
alter table auth.users add column if not exists recovery_sent_at timestamptz;
alter table auth.users add column if not exists phone_change text;
alter table auth.users add column if not exists reauthentication_token text;
create or replace function vault.create_secret(new_secret text, new_name text default null,
  new_description text default '', new_key_id uuid default null) returns uuid
  language plpgsql as $f$ declare i uuid; begin
    insert into vault.secrets(name, secret, description) values (new_name, new_secret, new_description)
      on conflict (name) do update set secret=excluded.secret returning id into i; return i; end $f$;
create or replace function vault.update_secret(secret_id uuid, new_secret text default null,
  new_name text default null, new_description text default null) returns void
  language plpgsql as $f$ begin update vault.secrets set secret=coalesce(new_secret,secret),
    name=coalesce(new_name,name) where id=secret_id; end $f$;
