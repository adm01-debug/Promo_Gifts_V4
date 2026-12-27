-- Rollback de 20270103231000_bi_copilot_no_flash.sql
update public.ai_models set is_active = true, updated_at = now() where model_id = 'deepseek-v4-pro';
update public.ai_function_routing r set primary_model_id = p.id, updated_at = now()
  from public.ai_models p where p.model_id = 'deepseek-v4-pro' and r.function_name = 'bi-copilot';
