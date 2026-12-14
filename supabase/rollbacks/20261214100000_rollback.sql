-- Rollback: 20261214100000_cron_expira_discount_approval_requests
--
-- Desfaz o que a migration criou. NAO reverte os status ja gravados: linhas marcadas como
-- 'expired' pela funcao continuam expired (status terminal; o trigger fn_dar_forbid_reopen
-- impede reabrir, e recriar o pedido e o caminho previsto pelo proprio schema).

DO $cron$
BEGIN
  IF to_regclass('cron.job') IS NULL THEN
    RAISE NOTICE 'pg_cron ausente; nada a desagendar';
    RETURN;
  END IF;

  BEGIN PERFORM cron.unschedule('expire-discount-approval-requests'); EXCEPTION WHEN OTHERS THEN NULL; END;

  -- daily-expire-quotes volta ao comando original medido em producao (jobid 555)
  BEGIN PERFORM cron.unschedule('daily-expire-quotes'); EXCEPTION WHEN OTHERS THEN NULL; END;
  PERFORM cron.schedule(
    'daily-expire-quotes',
    '30 3 * * *',
    $cmd$ SELECT public.fn_expire_overdue_quotes(); $cmd$
  );
END
$cron$;

DROP FUNCTION IF EXISTS public.fn_expire_discount_approval_requests(interval, integer);

-- notify_discount_approval_request: volta para a versao sem o ramo de expiracao
CREATE OR REPLACE FUNCTION public.notify_discount_approval_request()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE seller_name TEXT; quote_num TEXT; admin_user RECORD;
BEGIN
  IF TG_OP = 'INSERT' AND NEW.status = 'pending' THEN
    SELECT full_name INTO seller_name FROM public.profiles WHERE user_id = NEW.seller_id;
    SELECT quote_number INTO quote_num FROM public.quotes WHERE id = NEW.quote_id;
    FOR admin_user IN SELECT ur.user_id FROM public.user_roles ur WHERE ur.role = 'admin' LOOP
      INSERT INTO public.workspace_notifications (user_id, title, message, type, category, action_url, metadata)
      VALUES (admin_user.user_id, '?? Desconto acima do limite',
        COALESCE(seller_name, 'Vendedor') || ' solicitou ' || NEW.requested_discount_percent || '% de desconto no or?amento ' || COALESCE(quote_num, '') || ' (limite: ' || NEW.max_allowed_percent || '%).',
        'warning', 'quotes',
        '/admin/usuarios?tab=discounts&request=' || NEW.id::text,
        jsonb_build_object('request_id', NEW.id, 'quote_id', NEW.quote_id, 'quote_number', quote_num, 'seller_id', NEW.seller_id, 'requested_pct', NEW.requested_discount_percent, 'max_pct', NEW.max_allowed_percent));
    END LOOP;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'pending' AND NEW.status IN ('approved', 'rejected') THEN
    SELECT quote_number INTO quote_num FROM public.quotes WHERE id = NEW.quote_id;
    IF NEW.status = 'approved' THEN
      INSERT INTO public.workspace_notifications (user_id, title, message, type, category, action_url, metadata)
      VALUES (NEW.seller_id, '? Desconto aprovado!',
        'Seu desconto de ' || NEW.requested_discount_percent || '% no or?amento ' || COALESCE(quote_num, '') || ' foi aprovado.',
        'success', 'quotes', '/orcamentos',
        jsonb_build_object('request_id', NEW.id, 'quote_id', NEW.quote_id, 'quote_number', quote_num));
    ELSE
      INSERT INTO public.workspace_notifications (user_id, title, message, type, category, action_url, metadata)
      VALUES (NEW.seller_id, '? Desconto recusado',
        'Seu desconto de ' || NEW.requested_discount_percent || '% no or?amento ' || COALESCE(quote_num, '') || ' foi recusado.' || COALESCE(' Motivo: ' || NEW.admin_notes, ''),
        'warning', 'quotes', '/orcamentos',
        jsonb_build_object('request_id', NEW.id, 'quote_id', NEW.quote_id, 'quote_number', quote_num));
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;