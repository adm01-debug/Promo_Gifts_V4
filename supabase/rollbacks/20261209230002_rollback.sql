-- Rollback: 20261209190002_admin_recurring_errors_last_hour
-- Remove o wrapper admin_recurring_errors_last_hour(integer). A função original
-- fn_detect_recurring_errors_last_hour(integer) não é tocada. O card "Erros recorrentes" de
-- /admin/telemetria volta a dar erro até o front ser revertido (useRecurringErrors.ts).

DROP FUNCTION IF EXISTS public.admin_recurring_errors_last_hour(integer);
