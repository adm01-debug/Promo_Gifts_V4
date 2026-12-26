-- Liga o despachante da malha de eventos ao relogio.
--
-- A 20270101000000 entregou o barramento inteiro (outbox, outbox_entregas,
-- evento_destinos, as 7 funcoes) mas deixou o agendamento para cada sistema,
-- como o proprio comentario dela dizia ("Agendar e de cada sistema, na migration
-- de adocao"). Enquanto ninguem agendou, `outbox` acumulava e nada saia: as
-- edges `eventos-inbox` e `eventos-despachante` estao publicadas, mas quem as
-- chama e este job.
--
-- O segredo do cron fica no Vault (`promo_eventos_cron_secret`), no mesmo lugar
-- que `eventos_cron_valido` le — nao ha copia em env var para sair de sincronia.
-- O valor e gerado aqui e nunca sai do banco: o job so o repassa no cabecalho.
--
-- Reaplicavel: `cron.schedule` com o mesmo nome substitui o job, e o segredo so
-- e criado se ainda nao existir (rotacao e feita pelo dono, nao pela migration).

do $$
declare
  v_segredo text;
begin
  if to_regclass('vault.secrets') is null then
    raise notice 'sem Vault: o job do despachante nao sera agendado';
    return;
  end if;

  select decrypted_secret into v_segredo
    from vault.decrypted_secrets
   where name = 'promo_eventos_cron_secret'
   limit 1;

  if v_segredo is null then
    -- 48 bytes em hex = 96 caracteres, acima do minimo de 32 de eventos_cron_valido.
    v_segredo := encode(gen_random_bytes(48), 'hex');
    perform vault.create_secret(v_segredo, 'promo_eventos_cron_secret',
      'Valor enviado em x-cron-secret pelo job promo-eventos-despachante');
  end if;

  if to_regclass('cron.job') is null then
    raise notice 'sem pg_cron: o job do despachante nao sera agendado';
    return;
  end if;

  perform cron.schedule(
    'promo-eventos-despachante',
    '* * * * *',
    $cron$
    select net.http_post(
      url := 'https://doufsxqlfjyuvxuezpln.supabase.co/functions/v1/eventos-despachante',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets
                           where name = 'promo_eventos_cron_secret' limit 1)
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 30000
    )
    $cron$
  );
end;
$$;

-- Prova de que o agendamento ficou de pe. Se o Vault existia e o pg_cron existia,
-- o job tem de estar ativo: senao a migration aborta em vez de fingir sucesso.
do $$
begin
  if to_regclass('vault.secrets') is not null and to_regclass('cron.job') is not null then
    if not exists (select 1 from cron.job where jobname = 'promo-eventos-despachante' and active) then
      raise exception 'job promo-eventos-despachante nao ficou ativo';
    end if;
    if not exists (select 1 from vault.decrypted_secrets where name = 'promo_eventos_cron_secret') then
      raise exception 'segredo promo_eventos_cron_secret nao ficou no Vault';
    end if;
  end if;
end;
$$;

comment on function public.eventos_cron_valido(text) is
  'Confere o x-cron-secret do job promo-eventos-despachante contra promo_eventos_cron_secret no Vault. Agendado pela 20270101000500.';
