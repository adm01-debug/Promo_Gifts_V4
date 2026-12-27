-- Codigo de confirmacao (promover usuario, emitir e trocar chaves): o pedido volta a funcionar e so o e-mail leva o codigo.
--
-- Rollback: supabase/rollbacks/20270103225000_rollback.sql
--
-- 1) digest() e gen_random_bytes() moram em extensions: sem isso no caminho, todo pedido falhava (0 linhas em producao).
-- 2) O codigo e pedido so pelo servidor, que ja autenticou a pessoa e envia o e-mail.
-- 3) Codigo errado conta: a excecao desfazia a contagem.
-- 4) O limite de 5 pedidos por hora conta no registro de auditoria, que ninguem apaga; a limpeza dos vencidos nao o zera.
-- 5) As duas tabelas ficam so com o servidor. Nenhuma tela le nelas.
-- 6) A ficha emitida para um alvo nao serve para outro nem para uso sem alvo.
-- Depende de 20270102145000. Publicar junto step-up-verify e send-transactional-email, em qualquer ordem com esta migration: no
-- intervalo o fluxo continua recusando, como hoje. Nada e apagado. Reaplicavel.

do $$
begin
  if has_function_privilege('authenticated', 'public.verify_step_up_password(uuid, text)', 'execute')
     or not exists (select 1 from public.esteira_rpcs_protegidas where assinatura like 'public.verify_step_up_password(%') then
    raise exception 'aplique antes a 20270102145000';
  end if;
end $$;

revoke all on public.step_up_challenges, public.step_up_tokens from public, anon, authenticated;
revoke all on public.step_up_audit_log from public, anon, authenticated;
grant select on public.step_up_audit_log to authenticated;

CREATE OR REPLACE FUNCTION public.consume_step_up_token(_token text, _expected_action step_up_action, _expected_target text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'extensions', 'pg_temp'
AS $function$
DECLARE
  _uid UUID := auth.uid();
  _token_h TEXT;
  _row RECORD;
BEGIN
  IF _uid IS NULL THEN RETURN false; END IF;
  IF _token IS NULL OR length(_token) < 32 THEN RETURN false; END IF;

  IF NOT public.is_dev(_uid) THEN
    INSERT INTO public.step_up_audit_log(user_id, action, target_ref, event_type, metadata)
    VALUES (_uid, _expected_action, _expected_target, 'unauthorized', '{"reason":"role_lost_at_consume"}'::jsonb);
    RETURN false;
  END IF;

  _token_h := encode(digest(_token, 'sha256'), 'hex');

  SELECT * INTO _row FROM public.step_up_tokens
  WHERE token_hash = _token_h AND user_id = _uid AND consumed = false AND expires_at > now()
  FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO public.step_up_audit_log(user_id, action, target_ref, event_type, metadata)
    VALUES (_uid, _expected_action, _expected_target, 'failed', '{"reason":"token_invalid_or_expired"}'::jsonb);
    RETURN false;
  END IF;

  IF _row.action <> _expected_action THEN
    INSERT INTO public.step_up_audit_log(user_id, action, target_ref, event_type, token_id, metadata)
    VALUES (_uid, _expected_action, _expected_target, 'failed', _row.id, jsonb_build_object('reason','action_mismatch','expected',_expected_action,'got',_row.action));
    RETURN false;
  END IF;

  -- a ficha de um alvo so serve para ele, mesmo que quem consome nao diga o alvo
  IF _row.target_ref IS DISTINCT FROM _expected_target THEN
    INSERT INTO public.step_up_audit_log(user_id, action, target_ref, event_type, token_id, metadata)
    VALUES (_uid, _expected_action, _expected_target, 'failed', _row.id, '{"reason":"target_mismatch"}'::jsonb);
    RETURN false;
  END IF;

  UPDATE public.step_up_tokens SET consumed = true, consumed_at = now() WHERE id = _row.id;

  INSERT INTO public.step_up_audit_log(user_id, action, target_ref, event_type, token_id)
  VALUES (_uid, _expected_action, _expected_target, 'token_consumed', _row.id);

  RETURN true;
END;
$function$;

create or replace function public.request_step_up_challenge_for(
  _user_id uuid, _action public.step_up_action, _target_ref text default null, _ip inet default null, _user_agent text default null)
returns table (challenge_id uuid, otp_plain text, expires_at timestamptz)
language plpgsql
security definer
set search_path = pg_catalog, public, extensions, pg_temp
as $$
declare
  _otp text;
  _cid uuid;
  _exp timestamptz := now() + interval '5 minutes';
begin
  -- GUARD: so a edge step-up-verify (service_role) chama; o codigo volta para ela enviar por e-mail.
  if (select auth.role()) is distinct from 'service_role' then
    raise exception 'permission denied' using errcode = '42501';
  end if;
  if _user_id is null or not public.is_dev(_user_id) then
    raise exception 'forbidden: dev role required' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('step_up:' || _user_id::text, 0));
  if (select count(*) from step_up_audit_log a
       where a.user_id = _user_id and a.event_type = 'challenge_requested' and a.created_at > now() - interval '1 hour') >= 5 then
    raise exception 'rate_limited: too many step-up requests';
  end if;

  _otp := lpad(((('x' || encode(gen_random_bytes(4), 'hex'))::bit(32)::bigint) % 1000000)::text, 6, '0');
  insert into step_up_challenges (user_id, action, target_ref, otp_hash, expires_at, ip_address, user_agent)
  values (_user_id, _action, _target_ref, encode(digest(_otp || _user_id::text, 'sha256'), 'hex'), _exp, _ip, _user_agent)
  returning id into _cid;
  insert into step_up_audit_log (user_id, action, target_ref, event_type, challenge_id, ip_address, user_agent)
  values (_user_id, _action, _target_ref, 'challenge_requested', _cid, _ip, _user_agent);
  return query select _cid, _otp, _exp;
end;
$$;
revoke all on function public.request_step_up_challenge_for(uuid, public.step_up_action, text, inet, text) from public, anon, authenticated;
grant execute on function public.request_step_up_challenge_for(uuid, public.step_up_action, text, inet, text) to service_role;
-- a antiga devolvia o codigo a quem o pedia
revoke all on function public.request_step_up_challenge(public.step_up_action, text, inet, text) from public, anon, authenticated;
insert into public.esteira_rpcs_protegidas (assinatura, motivo) values
  ('public.request_step_up_challenge(step_up_action,text,inet,text)', 'devolve o codigo de confirmacao (20270103225000)'),
  ('public.request_step_up_challenge_for(uuid,step_up_action,text,inet,text)', 'devolve o codigo de confirmacao (20270103225000)')
on conflict (assinatura) do nothing;

create or replace function public.verify_step_up_otp(_challenge_id uuid, _otp text)
returns table (token text, expires_at timestamptz)
language plpgsql
security definer
set search_path = pg_catalog, public, extensions, pg_temp
as $$
declare
  _uid uuid := auth.uid();
  _row record;
  _token text;
  _tid uuid;
  _exp timestamptz := now() + interval '5 minutes';
begin
  if _uid is null then raise exception 'unauthorized'; end if;
  select * into _row from step_up_challenges c
   where c.id = _challenge_id and c.user_id = _uid and c.consumed = false and c.expires_at > now() for update;
  if not found then raise exception 'invalid_or_expired_challenge'; end if;
  if not _row.password_verified then raise exception 'password_not_verified_first'; end if;
  if _row.attempts >= _row.max_attempts then raise exception 'max_attempts_exceeded'; end if;

  if encode(digest(coalesce(_otp, '') || _uid::text, 'sha256'), 'hex') <> _row.otp_hash then
    update step_up_challenges set attempts = attempts + 1 where id = _challenge_id;
    insert into step_up_audit_log (user_id, action, target_ref, event_type, challenge_id, metadata)
    values (_uid, _row.action, _row.target_ref, 'failed', _challenge_id,
            jsonb_build_object('reason', 'wrong_otp', 'attempt', _row.attempts + 1));
    return; -- GUARD: nao trocar por excecao; ela desfaz a contagem.
  end if;

  _token := encode(gen_random_bytes(32), 'hex');
  insert into step_up_tokens (user_id, action, target_ref, token_hash, challenge_id, expires_at)
  values (_uid, _row.action, _row.target_ref, encode(digest(_token, 'sha256'), 'hex'), _challenge_id, _exp)
  returning id into _tid;
  update step_up_challenges set otp_verified = true, consumed = true where id = _challenge_id;
  insert into step_up_audit_log (user_id, action, target_ref, event_type, challenge_id, token_id)
  values (_uid, _row.action, _row.target_ref, 'otp_verified', _challenge_id, _tid),
         (_uid, _row.action, _row.target_ref, 'token_issued', _challenge_id, _tid);
  return query select _token, _exp;
end;
$$;
revoke all on function public.verify_step_up_otp(uuid, text) from public, anon;
grant execute on function public.verify_step_up_otp(uuid, text) to authenticated, service_role;
