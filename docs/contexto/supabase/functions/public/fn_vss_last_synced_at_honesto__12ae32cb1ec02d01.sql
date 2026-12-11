CREATE OR REPLACE FUNCTION public.fn_vss_last_synced_at_honesto()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  -- GUARD (BSG F1.2): carimbo de "sincronizado" sem dado novo e mentira (Spot 5 meses).
  -- So ignora last_synced_at, updated_at e sync_status; qualquer outra coluna que mude
  -- (quantidade, custo, janelas de reposicao, source, raw_data...) deixa o carimbo passar.
  -- ANTI-REGRESSAO: NAO REMOVER.
  IF NEW.last_synced_at IS DISTINCT FROM OLD.last_synced_at
     AND (to_jsonb(NEW) - 'last_synced_at' - 'updated_at' - 'sync_status')
         IS NOT DISTINCT FROM
         (to_jsonb(OLD) - 'last_synced_at' - 'updated_at' - 'sync_status')
  THEN
    NEW.last_synced_at := OLD.last_synced_at;
  END IF;
  RETURN NEW;
END;
$function$
