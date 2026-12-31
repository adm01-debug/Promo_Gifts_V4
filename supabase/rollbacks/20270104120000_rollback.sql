-- Rollback de 20270104120000_trilha_administrativa_so_insercao.sql
-- Desativa os gatilhos, sem removê-los. De propósito não devolve permissão de apagar ou alterar a
-- trilha, nem os trechos de limpeza retirados das rotinas.
ALTER TABLE public.admin_audit_log DISABLE TRIGGER trg_aal_so_insercao;
ALTER TABLE public.admin_audit_log DISABLE TRIGGER trg_aal_sem_truncate;
