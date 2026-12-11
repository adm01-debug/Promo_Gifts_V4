CREATE OR REPLACE FUNCTION public.fn_pdr_exige_aprovador_humano()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF NEW.status NOT IN ('approved', 'executed') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status IS NOT DISTINCT FROM NEW.status THEN
    RETURN NEW;  -- pedido que ja estava aprovado/executado: so muda nota etc.
  END IF;

  -- Mesma excecao que o guardiao de products ja aceita hoje (nada nesta migration a liga).
  IF COALESCE(current_setting('app.deactivation_approved', true), 'false') = 'true' THEN
    RETURN NEW;
  END IF;

  -- approved -> executed de pedido que ja tem aprovador gravado
  IF TG_OP = 'UPDATE' AND OLD.status = 'approved' AND NEW.status = 'executed'
     AND OLD.approved_by IS NOT NULL AND NEW.approved_by IS NOT DISTINCT FROM OLD.approved_by THEN
    RETURN NEW;
  END IF;

  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Pedido de desativacao % so pode ser aprovado por uma pessoa autenticada (use fn_approve_product_deactivation em /admin/descontinuados)', NEW.id
      USING ERRCODE = '42501';
  END IF;
  IF NEW.approved_by IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'Pedido de desativacao %: approved_by deve ser a pessoa que aprova', NEW.id
      USING ERRCODE = '42501';
  END IF;
  IF NOT public.is_admin_or_above(v_uid) THEN
    RAISE EXCEPTION 'Pedido de desativacao %: aprovar exige administrador ou superior', NEW.id
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$
