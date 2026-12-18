-- Migration: 20261227120000_catalogo_funcoes_de_gatilho_orfas
-- Rollback: supabase/rollbacks/20261227120000_rollback.sql
--
-- CAUSA (18/12/2026)
--   Em 2026-12-09 outro agente catalogou as funcoes de gatilho de public que nao estao anexadas a
--   nenhum gatilho, gravando o laudo no proprio COMMENT de cada funcao: qual a substituta viva, em que
--   linha do baseline ela esta, e o veredito "LEGADO (catalogado 2026-12-09, mantido, nao apagar)".
--   O trabalho ficou em 51 de 57. Medido hoje em producao (doufsxqlfjyuvxuezpln):
--
--     SELECT count(*) FROM pg_proc ... WHERE pg_get_function_result(oid) = 'trigger'
--       AND oid NOT IN (SELECT tgfoid FROM pg_trigger WHERE NOT tgisinternal)
--     -> 57 funcoes, 51 com COMMENT 'LEGADO%', 2 sem COMMENT nenhum, 4 com outro COMMENT.
--
--   As 5 que faltam estao abaixo. Nenhuma delas e regressao: cada uma foi conferida contra o que
--   realmente cobre a regra hoje. Esta migration fecha o catalogo, para o proximo agente nao refazer a
--   analise nem apagar por engano o que o dono mandou manter.
--
--   A mesma varredura foi feita nas 458 tabelas de public: 71 sem referencia no banco, das quais 36 sao
--   backups _bkp_* datados (criados de proposito por migrations) e 16 sao particoes de
--   supplier_products_raw_history (particao nunca aparece por nome: e alcancada pelo pai, que e
--   referenciado). Das 18 restantes, 15 tem consumidor em src/ ou supabase/functions/, mcp_sessions ja
--   foi catalogada em 2026-12-09 como MANTIDO (cookie do portal de fornecedor para MCP externo) e
--   secd_execute_revoked tem proposito escrito no COMMENT (livro-razao de rollback do endurecimento de
--   SECURITY DEFINER). Sobrou uma: system_error_logs, catalogada aqui tambem.
--
-- O QUE MUDA
--   Apenas COMMENT ON FUNCTION em 5 funcoes e COMMENT ON TABLE em 1 tabela. Nenhum corpo, nenhuma
--   assinatura, nenhum gatilho, nenhum GRANT, nenhuma policy e nenhum dado e tocado; nada e apagado nem
--   religado. Segue o mesmo padrao do catalogo de 2026-12-09, inclusive o sufixo
--   "|| Anterior: <comentario que existia>" quando havia um.
--
-- POR QUE NAO RELIGAR notify_new_order
--   Ela insere em workspace_notifications (user_id, title, message, type, category, action_url) com
--   user_id := NEW.seller_id. workspace_notifications.user_id e NOT NULL e orders.seller_id e ANULAVEL
--   (information_schema: is_nullable = YES; hoje 0 linhas nulas). Anexar o gatilho sem uma guarda de
--   seller_id faria a criacao de pedido falhar quando o vendedor vier nulo. Decisao de produto (a quem
--   avisar quando nao ha vendedor) fica com o dono: por isso catalogada, nao religada.

COMMENT ON FUNCTION public.notify_new_order() IS
  'LEGADO (catalogado 2026-12-18, mantido, nao apagar): nenhum gatilho a usa. Os 6 gatilhos vivos em '
  'orders sao set_updated_at_trigger, trg_audit_orders (fn_audit_row_change), '
  'trg_dispatch_order_webhook_event (dispatch_quote_webhook_event, webhook externo, nao aviso no app), '
  'trg_orders_gen_number (generate_order_number_v5), trg_orders_sync_seller e trg_orders_version — '
  'nenhum grava em workspace_notifications. No codigo, so 3 lugares inserem nessa tabela '
  '(src/hooks/bi/useSeasonalPeakNotifications.ts:71, src/lib/access/request-dev-access.ts:93, '
  'supabase/functions/send-transactional-email/index.ts:123) e nenhum e "novo pedido". Em producao: '
  '11267 notificacoes, 0 na categoria orders (categorias vivas: access_denied, integrations, quotes, '
  'security, system) — ou seja, nunca disparou. Modulo dormente: 5 pedidos, o ultimo de 2026-06-12. '
  'NAO religar como esta: workspace_notifications.user_id e NOT NULL e orders.seller_id e anulavel, '
  'entao o gatilho quebraria o INSERT de pedido com vendedor nulo. Religar exige guarda de seller_id '
  '+ decisao do dono sobre quem avisar nesse caso.';

COMMENT ON FUNCTION public.log_mcp_key_changes() IS
  'LEGADO (catalogado 2026-12-18, mantido, nao apagar): nenhum gatilho a usa. mcp_api_keys tem um unico '
  'gatilho, trg_owner__mcp_api_keys__created_by (enforce_created_by_owner). Nao e buraco de auditoria: a '
  'auditoria real de chave MCP e feita pela aplicacao, que grava em admin_audit_log com '
  'resource_type = mcp_api_key (supabase/functions/mcp-keys-issue/index.ts, passo 7) e e lida por '
  'src/components/admin/security/keys/audit/useMcpAuditFeed.ts e useStepUpAttempts.ts. Esta funcao e '
  'uma via paralela, por gatilho, do piloto "T28 Fase 3", nunca ativada. Religar duplicaria cada evento '
  'no feed de auditoria.';

COMMENT ON FUNCTION public.audit_mcp_api_keys_changes() IS
  'LEGADO (catalogado 2026-12-18, mantido, nao apagar): nenhum gatilho a usa; mesma via paralela de '
  'log_mcp_key_changes e audit_mcp_key_insert (piloto "T28 Fase 3" nunca ativado). A auditoria viva e a '
  'da aplicacao em admin_audit_log (supabase/functions/mcp-keys-issue/index.ts), lida por '
  'src/components/admin/security/keys/audit/useMcpAuditFeed.ts. Religar as tres duplicaria o feed. '
  '|| Anterior: Trigger de auditoria de MCP API keys. Executavel apenas pelo trigger owner. T28 piloto Fase 3.';

COMMENT ON FUNCTION public.audit_mcp_key_insert() IS
  'LEGADO (catalogado 2026-12-18, mantido, nao apagar): nenhum gatilho a usa; ver log_mcp_key_changes e '
  'audit_mcp_api_keys_changes. A auditoria de emissao de chave ja acontece na aplicacao '
  '(supabase/functions/mcp-keys-issue/index.ts grava admin_audit_log com resource_type = mcp_api_key). '
  '|| Anterior: Trigger de auditoria de MCP key INSERT. service_role apenas. T28 piloto Fase 3.';

COMMENT ON FUNCTION public.trg_update_is_thermal() IS
  'LEGADO (catalogado 2026-12-18, mantido, nao apagar): nenhum gatilho a usa. product_properties tem so '
  'set_updated_at_trigger e trg_arquivo_product_properties (fn_archive_deleted_product_row), e nenhum '
  'gatilho de products deriva is_thermal. Nao e funcionalidade perdida: products.is_thermal hoje e campo '
  'MANUAL do formulario (src/components/admin/products/ProductFormSchema.ts:79 com default false, '
  'enviado em ProductFormFullscreen.tsx:201) e lido na UI por useProductsManager.ts:253, '
  'useProductProperties.ts:63 e SupplierPropertyMappingsCard.tsx:47. Esta funcao automatizaria a '
  'derivacao a partir de fn_is_thermal_product e nunca foi ligada. Religar mudaria regra de negocio '
  '(campo manual passaria a ser sobrescrito a cada mudanca de propriedade) — decisao do dono. '
  '|| Anterior: Trigger para atualizar is_thermal quando properties mudam';

COMMENT ON TABLE public.system_error_logs IS
  'ORFA (catalogado 2026-12-18, mantida, nao apagar sem o dono): 0 linhas e nenhum escritor nem leitor '
  'em todo o sistema. Nenhuma funcao, view ou cron do banco a cita (varredura por corpo de funcao, '
  'definicao de view e cron.job em 18/12/2026) e nenhuma referencia em src/ nem em supabase/functions/ '
  'fora de integrations/supabase/types.ts. Colunas: user_id, function_name, error_message, stack_trace, '
  'metadata, severity. RLS ligada com 2 policies ("Users can insert their own error logs", INSERT, '
  'check auth.uid() = user_id OR user_id IS NULL; "Users can view their own error logs", SELECT, '
  'qual auth.uid() = user_id). authenticated tem GRANT de UPDATE e DELETE, mas NAO ha policy de UPDATE '
  'nem de DELETE, entao a RLS nega por omissao: nao e exploravel como esta. Redundante com os canais de '
  'erro vivos: frontend_telemetry (retencao pelo cron frontend-telemetry-retention), platform_failures '
  '(record_platform_failure), admin_audit_log e rls_denial_log. Apagar e DDL destrutivo (REGRA 7) e o '
  'ganho e nulo numa tabela vazia; se for religada como canal de erro do usuario, criar antes as '
  'policies de UPDATE/DELETE ou revogar esses GRANTs de authenticated (log de erro nao deve ser '
  'editavel por quem o gerou).';
