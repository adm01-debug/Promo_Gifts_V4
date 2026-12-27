-- IA de texto so no DeepSeek Flash: o assistente de BI era o ultimo no Pro.
--
-- Rollback: supabase/rollbacks/20270103231000_rollback.sql
--
-- Troca o modelo principal do bi-copilot e desativa o Pro no cadastro, para ninguem voltar a escolhe-lo. As reservas ficam como
-- estao. Reaplicavel.
update public.ai_function_routing r set primary_model_id = f.id, updated_at = now(),
       notes = 'Principal: DeepSeek V4 Flash. O Pro nao se usa, por ordem do dono.'
  from public.ai_models f, public.ai_models p
 where f.model_id = 'deepseek-v4-flash' and f.is_active and p.model_id = 'deepseek-v4-pro' and r.primary_model_id = p.id;
update public.ai_models m set is_active = false, updated_at = now()
 where m.model_id = 'deepseek-v4-pro' and m.is_active
   and not exists (select 1 from public.ai_function_routing r where r.primary_model_id = m.id or m.id = any (r.fallback_model_ids));
