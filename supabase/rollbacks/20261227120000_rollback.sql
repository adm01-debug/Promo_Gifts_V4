-- Rollback de 20261227120000_catalogo_funcoes_de_gatilho_orfas
--
-- Restaura os COMMENT das 5 funcoes exatamente como estavam em producao antes da migration
-- (lidos de obj_description(oid,'pg_proc') em 18/12/2026). Duas nao tinham comentario nenhum:
-- notify_new_order e log_mcp_key_changes, que voltam a NULL.
--
-- A migration so gravou texto em COMMENT: reverter nao mexe em corpo, assinatura, gatilho, GRANT,
-- tabela ou dado, e nao religa nenhuma funcao. O unico efeito de reverter e perder o laudo e fazer
-- o proximo agente refazer a analise (ou apagar por engano o que o dono mandou manter).

COMMENT ON FUNCTION public.notify_new_order() IS NULL;

COMMENT ON FUNCTION public.log_mcp_key_changes() IS NULL;

COMMENT ON FUNCTION public.audit_mcp_api_keys_changes() IS
  'Trigger de auditoria de MCP API keys. Executável apenas pelo trigger owner. T28 piloto Fase 3.';

COMMENT ON FUNCTION public.audit_mcp_key_insert() IS
  'Trigger de auditoria de MCP key INSERT. service_role apenas. T28 piloto Fase 3.';

COMMENT ON FUNCTION public.trg_update_is_thermal() IS
  'Trigger para atualizar is_thermal quando properties mudam';

-- system_error_logs nao tinha COMMENT antes da migration (obj_description = NULL).
COMMENT ON TABLE public.system_error_logs IS NULL;
