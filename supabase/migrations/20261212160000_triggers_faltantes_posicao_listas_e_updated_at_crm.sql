-- Migration: triggers_faltantes_posicao_listas_e_updated_at_crm
-- 2026-12-12
--
-- Recupera duas definições que existiam no repo mas nunca chegaram à produção
-- (gaps encontrados no cruzamento repo × produção de 2026-12-12):
--
-- 1. public.fn_favorite_lists_assign_position + trg_fl_assign_position
--    Vinha de 20260621000002_fix_favorites_security_position.sql, cujo apply falha
--    em produção porque a seção 1 (get_favorite_list_counts) tenta redefinir uma
--    função que já existe em versão superior (com guarda de admin e filtro de
--    arquivadas, e com DEFAULT no parâmetro). Aqui só entra a seção 2.
--    Sem o trigger, favorite_lists.position é o valor mandado pelo cliente —
--    duas criações concorrentes recebem a mesma posição e a ordenação quebra.
--
-- 2. public.set_crm_callback_events_updated_at + trg_crm_callback_events_updated_at
--    Vinha de 20260706223316_3cc4c8a9-....sql, cujo apply falha porque a tabela
--    crm_callback_events em produção usa received_at (não created_at) e os
--    índices daquela migration referenciam created_at. A RLS e as policies de
--    produção já são versões superiores (nomes em inglês) — não são tocadas aqui.
--    Sem o trigger, updated_at fica congelado em qualquer UPDATE.

CREATE OR REPLACE FUNCTION public.fn_favorite_lists_assign_position()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_max int;
BEGIN
  SELECT COALESCE(MAX(position), -1) + 1
    INTO v_max
    FROM public.favorite_lists
   WHERE user_id = NEW.user_id;
  NEW.position := v_max;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_fl_assign_position ON public.favorite_lists;
CREATE TRIGGER trg_fl_assign_position
  BEFORE INSERT ON public.favorite_lists
  FOR EACH ROW EXECUTE FUNCTION public.fn_favorite_lists_assign_position();

CREATE OR REPLACE FUNCTION public.set_crm_callback_events_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_crm_callback_events_updated_at ON public.crm_callback_events;
CREATE TRIGGER trg_crm_callback_events_updated_at
  BEFORE UPDATE ON public.crm_callback_events
  FOR EACH ROW EXECUTE FUNCTION public.set_crm_callback_events_updated_at();
