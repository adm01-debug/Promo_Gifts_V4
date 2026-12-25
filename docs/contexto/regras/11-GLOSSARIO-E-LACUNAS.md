# 11 · GLOSSÁRIO, DADOS DE REFERÊNCIA E LACUNAS

> Gerado automaticamente por AI Context Sync v1.3.2 · commit `08a2b671a4` · branch `main` · 2026-12-25 17:50 UTC
> Não edite à mão — regras humanas vão em `manual/`.

## Glossário do domínio (entidades do sistema)

| Termo | Significado / valores | Tamanho | Origem |
|---|---|---|---|
| `_alvo` | _(sem COMMENT ON TABLE — significado não documentado)_ | 2 colunas | migration |
| `_alvo_cat` | _(sem COMMENT ON TABLE — significado não documentado)_ | 4 colunas | migration |
| `_asia_api_staging` | _(sem COMMENT ON TABLE — significado não documentado)_ | 1 colunas | migration |
| `_bkp_asia_pp_20261208` | Descricao/embalagem dos produtos reais da Asia antes da 20261208180000 (rollback). Sem acesso pelo app. | 6 colunas | migration |
| `_bkp_categoria_20261208` | Copia da categoria dos produtos antes da 20261208160000 (rollback). Sem acesso pelo app. | 7 colunas | migration |
| `_bkp_depara_somarcas_20261208` | _(sem COMMENT ON TABLE — significado não documentado)_ | 4 colunas | migration |
| `_bkp_depara_spot_subtipo_20261208` | _(sem COMMENT ON TABLE — significado não documentado)_ | 6 colunas | migration |
| `_bkp_depara_xbz_asia_spot_20261208` | _(sem COMMENT ON TABLE — significado não documentado)_ | 6 colunas | migration |
| `_bkp_f24_backfill_prata_20261211` | F2.4 (20261211020000): valor de antes e de depois de cada célula da Prata preenchida a partir do Ouro (rollback exato). desfeito_em marca o que o fn_f24_desfaz_backfill já devolveu. Nada é apagado. Sem acesso pelo app. | 11 colunas | migration |
| `_bkp_f3c_locked_fields` | F3c (20261211060000): backup de products.locked_fields antes/depois de cada execução de fn_f3c_recalcula_travas (acao=recalculo) e de fn_f3c_desfaz_recalculo (acao=desfaz). Só inserção. Não apagar: é o caminho de volta das travas. | 7 colunas | migration |
| `_bkp_f4a_pad_cat_20261209190000` | _(sem COMMENT ON TABLE — significado não documentado)_ | 5 colunas | migration |
| `_bkp_f4a_pca_20261209190000` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | migration |
| `_bkp_f4a_pca_criadas_20261209190000` | _(sem COMMENT ON TABLE — significado não documentado)_ | 3 colunas | migration |
| `_bkp_f4a_products_cat_20261209190000` | _(sem COMMENT ON TABLE — significado não documentado)_ | 6 colunas | migration |
| `_bkp_f4b_pad_tec_20261209200000` | _(sem COMMENT ON TABLE — significado não documentado)_ | 5 colunas | migration |
| `_bkp_f4b_pm_criadas_20261209200000` | _(sem COMMENT ON TABLE — significado não documentado)_ | 3 colunas | migration |
| `_bkp_f4b_prod_mat_20261209200000` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | migration |
| `_bkp_f4b_svm_20261209200000` | _(sem COMMENT ON TABLE — significado não documentado)_ | 11 colunas | migration |
| `_bkp_f4b_svm_mudancas_20261209200000` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | migration |
| `_bkp_locked_fields_20261209` | locked_fields dos produtos ativos antes da 20261209160000 (rollback). liberados = travas que saíram; mantidos_duvidosos = travas que ficaram sem prova de edição humana. Sem acesso pelo app. | 6 colunas | migration |
| `_bkp_pad_categoria_decidida_20261209140000` | _(sem COMMENT ON TABLE — significado não documentado)_ | 5 colunas | migration |
| `_bkp_pad_tecnica_material_20261209180000` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | migration |
| `_bkp_padvar_color_origem_20261209180000` | _(sem COMMENT ON TABLE — significado não documentado)_ | 3 colunas | migration |
| `_bkp_pdr_f4c_20261209210000` | _(sem COMMENT ON TABLE — significado não documentado)_ | 1 colunas | migration |
| `_bkp_ppv_cor_requeue_20261220` | _(sem COMMENT ON TABLE — significado não documentado)_ | 6 colunas | migration |
| `_bkp_product_data_archive_20261209120000` | Cópia de segurança do arquivo product_data_archive (rollback da 20261209120000). Imutável; não apagar. | 8 colunas | migration |
| `_bkp_products_padronizacao_id_20261209150000` | F2.3: produtos que receberam products.padronizacao_id no backfill da migration 20261209150000 (valor anterior: sempre NULL). Usada so pelo rollback. | 3 colunas | migration |
| `_bkp_products_padronizacao_id_20261221` | _(sem COMMENT ON TABLE — significado não documentado)_ | 3 colunas | migration |
| `_bkp_profiles_org_20261206` | _(sem COMMENT ON TABLE — significado não documentado)_ | 2 colunas | migration |
| `_bkp_pvp_products_20261213` | _(sem COMMENT ON TABLE — significado não documentado)_ | 3 colunas | migration |
| `_bkp_pvp_pv_20261213` | _(sem COMMENT ON TABLE — significado não documentado)_ | 17 colunas | migration |
| `_bkp_pvp_vss_20261213` | _(sem COMMENT ON TABLE — significado não documentado)_ | 2 colunas | migration |
| `_bkp_spr_cor_requeue_20261220` | _(sem COMMENT ON TABLE — significado não documentado)_ | 10 colunas | migration |
| `_bkp_supplier_colors_cor_20261220` | _(sem COMMENT ON TABLE — significado não documentado)_ | 5 colunas | migration |
| `_bkp_vss_stock_synced_at_20261213` | _(sem COMMENT ON TABLE — significado não documentado)_ | 4 colunas | migration |
| `_corr` | _(sem COMMENT ON TABLE — significado não documentado)_ | 10 colunas | migration |
| `_dec` | _(sem COMMENT ON TABLE — significado não documentado)_ | 4 colunas | migration |
| `_deprecated_silver_images_queue_20260606` | Camada Silver — fila de imagens.  | 23 colunas | migration |
| `_deprecated_silver_print_areas_20260606` | Camada Silver — área de gravação normalizada.  | 26 colunas | migration |
| `_deprecated_silver_products_20260606` | Camada Silver — produto normalizado por fornecedor.  | 54 colunas | migration |
| `_deprecated_silver_variants_20260606` | Camada Silver — variante normalizada por fornecedor.  | 42 colunas | migration |
| `_kw` | _(sem COMMENT ON TABLE — significado não documentado)_ | 2 colunas | migration |
| `_mudanca` | _(sem COMMENT ON TABLE — significado não documentado)_ | 4 colunas | migration |
| `_nova` | _(sem COMMENT ON TABLE — significado não documentado)_ | 3 colunas | migration |
| `_novas` | _(sem COMMENT ON TABLE — significado não documentado)_ | 2 colunas | migration |
| `_p06_before` | _(sem COMMENT ON TABLE — significado não documentado)_ | 2 colunas | migration |
| `_pp` | _(sem COMMENT ON TABLE — significado não documentado)_ | 4 colunas | migration |
| `_qa_pct_results` | LEGADO (catalogado 2026-12-09, mantido, nao apagar): Nenhum. Sem referência em funções, views, crons, src/ ou edges. O ’criação de tabela’ está só no baseline (supabase/baseline/20261208120000_baseline_schema.sql:77625) e foi criada ao vivo. RLS ligada em… \|\| Anterior: Resultados detalhados de testes de regressão de percentuais/limiares, incluindo valores de entrada, bloco esperado/observado e aprovação do caso. | 10 colunas | migration |
| `_r1_cores` | _(sem COMMENT ON TABLE — significado não documentado)_ | 2 colunas | migration |
| `_r1_familias` | _(sem COMMENT ON TABLE — significado não documentado)_ | 1 colunas | migration |
| `_r1_regras` | _(sem COMMENT ON TABLE — significado não documentado)_ | 3 colunas | migration |
| `_sem_pessoa` | _(sem COMMENT ON TABLE — significado não documentado)_ | 1 colunas | migration |
| `_tam` | _(sem COMMENT ON TABLE — significado não documentado)_ | 3 colunas | migration |
| `access_blocked_log` | Log de acessos bloqueados pelo sistema de segurança (geo/IP blocking).  STATUS: Tabela pronta e estruturada — aguarda implementação do escritor (edge function). ⚠️ NENHUMA função ou trigger escreve aqui ainda. 0 registros em jun/2026.  PROPÓSITO:   Registrar toda tentativa de acesso bloqueada pelas regras de segurança:   bloqueio por IP, geolocalização, país não permitido, cidade bloqueada, etc.   Serve como auditoria forense e base para alertas de segurança.  ESCRITOR PENDENTE (a implementar):   Edge function 'geo-access-control' deve inserir aqui ao bloquear um acesso.    🔑 OBRIGATÓRIO: a edge function DEVE usar a chave service_role (não anon).      A policy de INSERT exige authenticated + is_admin_or_above().      Requisições bloqueadas são anônimas — só service_role bypassa a RLS.      Se usar anon key, o INSERT falha silenciosamente e o log fica vazio.    Exemplo de chamada via supabaseAdmin (service_role):     const supabaseAdmin = createClient(url, SERVICE_ROLE_KEY);     await supabaseAdmin.from('access_blocked_log').insert({       ip_address: req.ip,       block_reason: 'country_not_allowed',       email: user?.email ?? null,       city, state, country,       user_agent: req.headers['user-agent']     });    Razões válidas para block_reason:     - 'ip_blocked'          → IP na lista negra (ip_access_control)     - 'country_not_allowed'  → país fora de geo_allowed_countries     - 'city_blocked'         → cidade na blacklist (city_whitelist)     - 'rate_limit'           → muitas tentativas em curto período     - 'suspicious_pattern'   → comportamento anômalo detectado  RLS POLICIES (2 ativas):   - INSERT: authenticated + is_admin_or_above() → inserção manual por admin   - SELECT: authenticated + is_admin_or_above() → leitura de auditoria por admin   - UPDATE: sem policy → log imutável (append-only por design)   - DELETE: sem policy → auditoria preservada permanentemente   ⚠️ Edge function não usa estas policies — usa service_role que bypassa RLS.  ÍNDICES (criados em 2026-06-15):   - idx_access_blocked_log_created_at (created_at DESC) → queries de auditoria por período   - idx_access_blocked_log_ip (ip_address) → busca de IP específico bloqueado  TABELAS DO MESMO ECOSSISTEMA DE SEGURANÇA:   - ip_access_control      → define IPs bloqueados/permitidos (1 regra ativa)   - login_attempts         → log de tentativas de login (1.240 registros ativos)   - ip_whitelist           → IPs sempre permitidos (vazia — a preencher)   - city_whitelist         → cidades permitidas/bloqueadas (vazia — a preencher)   - geo_allowed_countries  → países permitidos (vazia — a preencher)   - user_allowed_ips       → IPs liberados por usuário (vazia — a preencher)  CAMPOS:   - id           → uuid gerado automaticamente   - email        → conta que tentou acessar (nullable — pode ser anônimo)   - ip_address   → IP de origem (obrigatório, NOT NULL)   - city/state/country → geolocalização do IP (via serviço externo)   - block_reason → motivo do bloqueio (obrigatório, NOT NULL)   - user_agent   → browser/dispositivo de origem   - created_at   → timestamp automático (now()) | 9 colunas | migration |
| `access_security_settings` | Singleton de configuracao de seguranca do sistema (sempre 1 linha). Criada em 2026-05-24, provavelmente pelo Lovable ao montar o painel admin de seguranca.  PROPOSITO: armazenar os parametros globais que controlam:   • bloqueio por IP (ip_whitelist_enabled + tabela ip_whitelist)   • bloqueio por cidade (city_whitelist_enabled + tabela city_whitelist)   • bloqueio de localizacoes desconhecidas (block_unknown_locations)   • lockout por tentativas falhas (max_failed_attempts + lockout_duration_minutes)   • modo strict (strict_access_mode)  ESTADO ATUAL (2026-06-15): FEATURE INCOMPLETA   • Frontend consegue ler e gravar esta tabela via RLS (admin/dev).   • NENHUMA funcao Postgres le esses flags e age sobre eles.   • Ou seja: mesmo que ip_whitelist_enabled = true, NADA e bloqueado.   • A tabela e um cockpit sem motor.  ECOSSISTEMA RELACIONADO (tabelas irmas):   • ip_whitelist             (0 linhas) — lista de IPs permitidos   • city_whitelist           (0 linhas) — lista de cidades permitidas   • access_blocked_log       (0 linhas) — log de acessos bloqueados   • login_attempts           (1.240 linhas) — UNICA tabela ativa do ecosistema   • auth_login_attempts      (0 linhas) — duplicata inativa de login_attempts   • ip_access_control        (1 linha)  — controle adicional de IP   • device_login_notifications (0 linhas)   • security_settings        (0 linhas) — alternativa key-value, vazia   • mcp_access_violations    (0 linhas)  PROXIMO PASSO: implementar fn_enforce_security_settings() e fn_check_login_allowed(p_ip, p_user_id, p_city) que leiam esta tabela e apliquem os bloqueios. Ver comentario de roadmap nas colunas abaixo.  NAO ARQUIVAR / NAO DROPAR — tabela de feature incompleta, nao abandonada. | 9 colunas | migration |
| `acesso_auditoria` | _(sem COMMENT ON TABLE — significado não documentado)_ | 11 colunas | migration |
| `acesso_delegacao` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | migration |
| `acesso_papeis` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | migration |
| `acesso_usuario` | _(sem COMMENT ON TABLE — significado não documentado)_ | 14 colunas | migration |
| `achievements` | _(sem COMMENT ON TABLE — significado não documentado)_ | 12 colunas | migration |
| `admin_audit_log` | LIVRO DE OCORRÊNCIAS ADMINISTRATIVAS — trilha imutável de ações de alto risco executadas por admins.  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ O QUE É ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ Equivalente ao livro de ocorrências de segurança de um datacenter. Registra SOMENTE eventos administrativos de alto risco: logouts forçados, cutover de banco, hardening de segurança, bloqueio de rotas, revogação de chaves MCP. NÃO é lugar para erros de frontend — esses vão para frontend_telemetry.  Estado atual (2026-06-15): ~40 linhas. Normal. Saudável. Tamanho: 88 KB (limite operacional esperado: < 5 MB).  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ QUEM ESCREVE AQUI ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ Funções de backend autorizadas (todas SECURITY DEFINER):   • log_audit(action, resource_type, resource_id, details)  → chamada genérica   • log_user_logout(user_id)                               → logout forçado   • log_access_denied(...)                                 → rota bloqueada   • log_mcp_key_changes / audit_mcp_key_insert / _revoke   → ciclo de vida de chaves MCP   • audit_mcp_api_keys_changes                             → trigger em mcp_sessions   • audit_user_role_changes                                → trigger em user_roles   • auto_block_extreme_offenders                           → bloqueio automático de IPs   • force_user_logout                                      → admin expulsa sessão   • record_dev_route_telemetry                             → acesso a rotas de dev   • execute_role_migration_batch                           → migração de papéis em lote  NUNCA escrever diretamente via supabase.from('admin_audit_log').insert() no frontend — RLS bloqueará se o usuário não for is_admin_or_above().  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ RLS (ROW LEVEL SECURITY) ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ INSERT → authenticated + is_admin_or_above(uid) + user_id = auth.uid() SELECT → authenticated + can_view_audit_logs(uid) UPDATE → BLOQUEADO (não existe policy) DELETE → BLOQUEADO (não existe policy) anon   → ZERO acesso  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ VALORES ESPERADOS EM `action` ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━   user.logout         → admin ou sistema expirou uma sessão   user.login          → login administrativo registrado   cutover             → troca de ambiente / migração crítica   hardening           → operação de segurança aplicada   route.access_denied → tentativa de acesso a rota restrita   route.ux_event      → evento de UX em rota administrativa   mcp_key_insert      → nova chave MCP criada   mcp_key_revoke      → chave MCP revogada   role_change         → papel de usuário alterado   force_logout        → sessão encerrada à força por admin   access_denied       → acesso negado (genérico)  SE APARECER `client_error` → BUG NO FRONTEND. Ver seção HISTÓRICO abaixo.  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ COM QUEM CONVIVE ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━   frontend_telemetry  → AQUI vão os erros de frontend (React/JS).                         Tem RLS para anon + authenticated.                         Retenção: 30 dias via fn_cleanup_log_tables.    mcp_sessions        → trigger audit_mcp_api_keys_changes escreve aqui                         quando uma sessão MCP é criada/revogada.    user_roles          → trigger audit_user_role_changes escreve aqui                         quando um papel é alterado.    login_attempts      → tabela irmã para tentativas de login (não aqui).    bot_detection_log   → tabela irmã para detecção de bots (não aqui).  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ RETENÇÃO E CLEANUP ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ Gerenciada por DUAS funções (redundância intencional):    fn_cleanup_log_tables()      → roda TODO DOMINGO 03:00 (cron job 50)     • action != 'client_error' → deleta rows com created_at > 90 dias     • action = 'client_error'  → deleta rows com created_at > 7 dias    cleanup_security_logs()      → roda TODO DIA 03:30 (cron job 21)     • Mesma lógica 90d / 7d (belt + suspenders)    clean_old_audit_logs(days)   → função manual para admins (parâmetro livre)  Esperado: < 500 rows em produção normal. Se > 5.000 rows → investigar se o frontend está escrevendo client_error nesta tabela por engano.  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ COMO RECUPERAR QUANDO TRAVA ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ SINTOMA 1 — Tabela com > 10.000 rows de 'client_error':   O frontend voltou a escrever aqui por engano (regressão em error-reporter.ts).   SOLUÇÃO:     DELETE FROM admin_audit_log WHERE action = 'client_error';     VACUUM FULL admin_audit_log;   E corrigir src/lib/error-reporter.ts → .from('frontend_telemetry')  SINTOMA 2 — INSERT falhando com "new row violates row-level security":   O código chamante não é admin ou está passando user_id errado.   SOLUÇÃO: chamar via SECURITY DEFINER function (log_audit), nunca direto.  SINTOMA 3 — Tabela ocupando > 500 MB:   Cleanup não está rodando. Verificar:     SELECT * FROM cron.job WHERE jobname IN ('cleanup-security-logs','cleanup-log-tables-weekly');   Se inactive → SELECT cron.alter_job(job_id, active := true);  SINTOMA 4 — VACUUM FULL necessário (bloat > 20%):   VACUUM FULL public.admin_audit_log;  -- requer lock breve (~40 rows = < 1s)  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ HISTÓRICO DE CORREÇÕES ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ 2026-06-15 — CORREÇÃO CRÍTICA (PR #774, commit b75607d):   PROBLEMA: src/lib/error-reporter.ts enviava TODOS os erros React/JS para   esta tabela com action='client_error'. Resultado: 42.946 linhas de ruído   de desenvolvimento acumuladas (60 MB em uma tabela de auditoria).   CAUSA RAIZ: erro de design — a tabela de audit foi usada como sink de   telemetria de frontend porque era a mais acessível para usuários autenticados.   SOLUÇÃO:     1. DELETE 42.946 rows (action='client_error')     2. VACUUM FULL → 60 MB → 88 KB     3. error-reporter.ts redirecionado para frontend_telemetry     4. Belt+suspenders: cleanup automático de client_error com 7 dias     5. Retention de audit real harmonizada para 90 dias em ambas as funções        (era 365 dias em cleanup_security_logs — conflito com fn_cleanup_log_tables) | 10 colunas | migration |
| `admin_audit_log_y2025m12` | _(sem COMMENT ON TABLE — significado não documentado)_ | 16 colunas | migration |
| `admin_audit_log_y2026m01` | _(sem COMMENT ON TABLE — significado não documentado)_ | 16 colunas | migration |
| `admin_audit_log_y2026m02` | _(sem COMMENT ON TABLE — significado não documentado)_ | 16 colunas | migration |
| `admin_audit_log_y2026m03` | _(sem COMMENT ON TABLE — significado não documentado)_ | 16 colunas | migration |
| `admin_audit_log_y2026m04` | _(sem COMMENT ON TABLE — significado não documentado)_ | 16 colunas | migration |
| `admin_audit_log_y2026m05` | _(sem COMMENT ON TABLE — significado não documentado)_ | 16 colunas | migration |
| `admin_audit_log_y2026m06` | _(sem COMMENT ON TABLE — significado não documentado)_ | 16 colunas | migration |
| `admin_settings` | Key-value store de configurações globais do painel admin. Padrão: 1 linha por configuração, chave única, valor em JSONB livre. Criada em 20260514 (migration t39_create_missing_tables_part3).  PROPÓSITO:   Persistir preferências e parâmetros configuráveis pelo admin   que precisam ser compartilhados entre máquinas sem necessidade   de deploy. Todos os admins leem/escrevem o mesmo valor.  CONSUMIDORES (frontend — src/hooks/admin/):   useRetestCooldownSetting.ts     chave: retest_cooldown \| valor: { ms: number }     uso  : cooldown em ms do botão Testar novamente nos cards de            conexão de fornecedores. Default: 3000. Presets: [3000,10000,30000,60000].    useIntelligenceBadgeSettings.ts     chave: intelligence_badges     valor: { hotItem:{enabled:bool}, bestSeller:{enabled:bool, minAvgDailyDepletion7d:number} }     uso  : liga/desliga badges Hot Item e Best-seller no ProductCard.            Default: hotItem enabled=true, bestSeller enabled=true threshold=15.  PADRÃO DE ACESSO (ambos os hooks):   Leitura : supabase.from(admin_settings).select(value).eq(key,KEY).maybeSingle()   Gravação: supabase.from(admin_settings).upsert({key,value},{onConflict:key})   Cache module-level + broadcast pattern — fetch único por sessão por chave.  RLS:   SELECT/INSERT/UPDATE → authenticated com has_role(uid, admin)   DELETE               → sem policy (bloqueado implicitamente pelo RLS)   anon                 → sem GRANT  INFRAESTRUTURA:   Trigger: update_admin_settings_updated_at → BEFORE UPDATE → update_updated_at_column()   FK em updated_by: pendente (melhoria #3)   Nenhuma função Postgres acessa esta tabela — só frontend.   Nenhuma view depende desta tabela.  ESTADO: 0 linhas (2026-06-15) — admins usando defaults do frontend. NÃO ARQUIVAR / NÃO DROPAR — tabela ativa com consumidores no frontend. | 6 colunas | migration |
| `ai_enrichment_queue` | Fila de enriquecimento AI (DeepSeek). Registros pendentes são consumidos pelo n8n e resultados salvos via fn_save_ai_enrichment_results. | 15 colunas | migration |
| `ai_function_routing` | Function → model routing. The primary is tried first, then fallbacks in order. required_capabilities filters out invalid fallbacks at runtime. | 11 colunas | migration |
| `ai_models` | Models offered by each provider. capabilities JSON: {chat,vision_in,image_out,streaming,tools,json_mode,reasoning,multilingual}. Costs in USD/1M tokens (editable). | 14 colunas | migration |
| `ai_providers` | AI provider catalog (Lovable, OpenAI, Anthropic, Google, DeepSeek, custom). Managed via /admin/conexoes. | 21 colunas | migration |
| `ai_routing_decisions` | Per-call audit of router decisions. attempted_outcomes is an array of {model_id, status, error_kind, latency_ms} mirroring attempted_models order. | 14 colunas | migration |
| `ai_usage_events` | Eventos resumidos de uso de IA por usuário/função, com tipo de evento e metadados opcionais. Não confundir com ai_usage_logs, que registra consumo detalhado por chamada. | 6 colunas | migration |
| `ai_usage_logs` | Per-call AI usage events. Inserted as status=pending by acquire_ai_quota, then UPDATEd to success/error after the call completes. Read by useAiUsage hook for dashboards. | 14 colunas | migration |
| `ai_usage_quotas` | Per-role monthly AI request limits. Looked up by check_ai_quota using user primary role. Editable by admin/dev via UI. | 6 colunas | migration |
| `analytics_events` | LEGADO (catalogado 2026-12-09, mantido, nao apagar): Ninguém grava nem lê: zero .from(’analytics_events’) em src/ e edges (só types.ts e a lista SYSTEM_TABLES em supabase/functions/_shared/external-db-config.ts:127, que a bloqueia). Só o trigger trg_anon_rate_guard (baseline:106241) e VACUUM semanal (cron… \|\| Anterior: [Etapa 7] RLS corrigido: SELECT escopado a self+supervisor (era USING true vazando). INSERT permite anon (tracking público) sem atribuir a user. DELETE só dev. | 3 colunas | migration |
| `anon_catalog_grant_audit_log` | Snapshots de auditoria dos grants de leitura do catálogo para anon, com contagem de violações e detalhes JSON da checagem. | 3 colunas | migration |
| `anon_insert_rate` | Contadores (tabela\|ip\|minuto) do guard fn_anon_insert_rate_guard. Só o trigger (SECURITY DEFINER) escreve; purga via cron anon-insert-rate-purge. | 3 colunas | migration |
| `archive._cleanup_manifest` | Audit log of the database faxina (cleanup). One row per object moved public->archive, with evidence, enabling precise one-command rollback. | 10 colunas | migration |
| `archive.attribute_equivalences` | De-para entre valores de atributos de fornecedores e atributos padronizados do catálogo Promo Brindes. Alimenta fn_promote_padronizacao ao promover Silver→Gold para normalizar Properties/Certificates/Materials. | 19 colunas | migration |
| `archive.category_relationships` | Representações de relações hierárquicas/importadas entre categorias, com IDs e nomes dos pais/filhos, referências Bitrix e profundidade. Para a hierarquia canônica do catálogo, usar categories.parent_id e category_ancestors. | 10 colunas | migration |
| `archive.collection_item_reactions` | Reações anônimas a itens de coleções compartilhadas, identificadas por collection_id/item_id e anon_id; hashes reduzem a exposição de IP. | 8 colunas | migration |
| `archive.comparison_reactions` | Reações anônimas a itens de uma comparação compartilhada, identificados pelo comparison_id e item_index. | 8 colunas | migration |
| `archive.conversation_delivery_status` | Estado de entrega de eventos de conversa, com erro e timestamp da última atualização. | 5 colunas | migration |
| `archive.favorite_item_reactions` | Migrado do Lovable em 2026-05-22 (Lote C). Reações públicas em listas de favoritos compartilhadas. | 8 colunas | migration |
| `archive.magic_up_comments` | Comentários de usuários sobre gerações Magic Up, com autoria de exibição e opção de visibilidade pública. | 7 colunas | migration |
| `archive.magic_up_public_shares` | Compartilhamentos públicos tokenizados de gerações ou campanhas Magic Up, com validade, permissões e estado. | 12 colunas | migration |
| `archive.notification_templates` | Modelos reutilizáveis de notificações, identificados por code, com assunto, corpo e lista JSON de variáveis esperadas. is_active controla disponibilidade para envio. | 9 colunas | migration |
| `archive.order_item_personalizations` | Detalhes de personalização associados a uma linha de pedido: técnica, local, imagem/texto e ajuste de preço. order_item_id identifica a linha comercial. | 11 colunas | migration |
| `archive.product_search_logs` | Telemetria agregada de buscas de produtos: consulta, filtros, número de resultados e latência. Não guarda o conjunto completo de produtos retornados. | 6 colunas | migration |
| `archive.push_subscriptions` | Inscrições de usuários para receber notificações push. | 7 colunas | migration |
| `archive.search_queries` | Histórico de consultas de busca, filtros aplicados, quantidade de resultados e eventual produto clicado. Uso analítico/UX; não é fonte de eventos de busca do catálogo em tempo real. | 7 colunas | migration |
| `archive.seo_audit_log` | Histórico de auditorias SEO para tracking de melhorias ao longo do tempo. | 12 colunas | migration |
| `archive.sm_worker_partitions` | Controle de partições de trabalho dos workers Só Marcas. Registra contagens de SKUs/imagens, erros, estado e timestamps de execução por worker_id. | 12 colunas | migration |
| `archive.supplier_field_priority` | Define qual fornecedor prevalece para cada campo quando há múltiplos | 8 colunas | migration |
| `archive.system_changelog` | Changelog histórico de otimizações aplicadas ao sistema. Auditoria perene de mudanças estruturais. | 9 colunas | migration |
| `archive.user_allowed_ips` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | migration |
| `archive.user_filter_presets` | Predefinições de filtros associadas a usuários. filters armazena os critérios JSON; is_global distingue presets compartilhados de presets pessoais. | 8 colunas | migration |
| `art_file_attachments` | Arquivos de arte anexados por usuário a mockup e/ou cotação, com metadados do arquivo, caminho/URL e notas. | 13 colunas | migration |
| `asia_image_import_queue` | MANTIDO (catalogado 2026-12-09): Fila de imagens do fornecedor Asia Import a subir para o Cloudflare Images (status pending, uploading, done e erro). Alimenta a galeria de \| Uso: Interna e ativa, só por cron e funções. Cron asia-enqueue-new-products (’21,51 1-8 * * *’) chama fn_asia_enqueue_primary_url_images (INSERT em baseline:14167).… \|\| Anterior: Fila de ingestão de imagens do fornecedor Asia Import. Cada registro identifica produto-pai/variante, URL de origem, tipo/ordem da imagem, tentativas e estado de upload/promoção para product_images. | 16 colunas | migration |
| `asia_legacy_upload_queue` | Upload CF Images para 382 produtos ASIA/XBZ com primary_image_url não-CF. Criado em 2026-06-10. | 13 colunas | migration |
| `asia_upload_mapping` | MANTIDO (catalogado 2026-12-09): Rastreia cada requisição pg_net enviada ao Cloudflare Images para a fila de imagens da Asia (request_id, queue_id, status pending, done ou stale). Liga a resposta HTTP assíncrona ao item da \| Uso: Interna e ativa, chamada pelo cron asia-image-uploader via fn_asia_run_image_cycle. fn_asia_dispatch_queue_batch faz INSERT (baseline:14140),… \|\| Anterior: Rastreia requisições pg_net para upload de imagens Asia Import ao Cloudflare Images | 8 colunas | migration |
| `attribute_definitions` | Definições de atributos de produtos: nome, tipo de dado, unidade, valores possíveis, validação e comportamento de exibição ou filtragem. | 21 colunas | migration |
| `attribute_equivalences` | De-para entre valores de atributos de fornecedores e atributos padronizados do catálogo Promo Brindes.  | 19 colunas | migration |
| `attribute_groups` | Grupos usados para organizar definições de atributos de produtos dentro de uma organização. | 10 colunas | migration |
| `audit_log` | Trilha de auditoria generica por entidade (application-level), escrita por useAuditLog.logAction (INSERT/UPDATE/DELETE) e lida por fetchAuditHistory/fetchAllAuditLogs. Imutavel; leitura dev-only (can_view_audit_logs); embed profiles:user_id via FK. fix_version 2026-06-26. NAO adicionar triggers (duplicaria escritas da app). | 10 colunas | migration |
| `audit_log_gravacao` | Audit log de mudanças em tabela_preco_gravacao_oficial e _faixa. RLS ativada em 2026-05-09 (Etapa 1 plano unificação). Triggers SECDEF bypassam RLS p/ INSERT. | 10 colunas | migration |
| `audit_logs` | _(sem COMMENT ON TABLE — significado não documentado)_ | 6 colunas | migration |
| `audit_trail` | _(sem COMMENT ON TABLE — significado não documentado)_ | 3 colunas | migration |
| `auth.identities` | _(sem COMMENT ON TABLE — significado não documentado)_ | 5 colunas | migration |
| `auth.mfa_factors` | _(sem COMMENT ON TABLE — significado não documentado)_ | 5 colunas | migration |
| `auth.refresh_tokens` | _(sem COMMENT ON TABLE — significado não documentado)_ | 5 colunas | migration |
| `auth.sessions` | _(sem COMMENT ON TABLE — significado não documentado)_ | 5 colunas | migration |
| `auth.users` | _(sem COMMENT ON TABLE — significado não documentado)_ | 3 colunas | migration |
| `auth_login_attempts` | Versao mais recente de login_attempts (com metadata). Atualmente vazia. login_attempts e a tabela populada (203 registros). Consolidacao pendente. | 7 colunas | migration |
| `auto_tag_rules` | Regras configuráveis de atribuição automática de tags a produtos. Cada regra define condição, campo/operador/valor, prioridade, tag de destino e estado ativo. | 13 colunas | migration |
| `b2b_collection_products` | Vínculos entre coleções B2B e produtos, com ordenação própria. | 5 colunas | migration |
| `b2b_collections` | Coleções B2B de produtos, com visibilidade, destaque e ordenação próprios. Esta tabela é distinta de public.collections. | 12 colunas | migration |
| `binding_colors` | MANTIDO (catalogado 2026-12-09): Vocabulário de cores de espiral/encadernação (4 linhas). Preenche \| Uso: fn_promote_notebook_specs resolve a cor (baseline:39079). Essa função roda no cron notebook-specs-daily, ’7 5 * * *’, ativo (cron_jobs.json, jobid 106, via… \|\| Anterior: Vocabulário de cores de espiral/encadernação, com código hexadecimal opcional. | 8 colunas | migration |
| `binding_types` | MANTIDO (catalogado 2026-12-09): Vocabulário de tipos de encadernação (espiral, wire-o, argolas/fichário, costura etc., 8 linhas), com max_sheets. Preenche \| Uso: fn_promote_notebook_specs (baseline:39078), no cron notebook-specs-daily (jobid 106, ativo). FK product_notebook_specs_binding_type_id_fkey (baseline:108981).… \|\| Anterior: Vocabulário de tipos de encadernação para especificações de cadernos e materiais gráficos. | 10 colunas | migration |
| `bitrix_clients` | Cache local de clientes do CRM (Bitrix). Consumida por QuotesKanbanPage e useSimulation. | 5 colunas | migration |
| `bitrix_deals` | _(sem COMMENT ON TABLE — significado não documentado)_ | 11 colunas | migration |
| `bitrix_sync_logs` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | migration |
| `bot_detection_log` | Eventos de detecção automatizada de bots e abuso, com IP, agente de usuário, score, ação tomada e metadados. A coluna blocked distingue bloqueio efetivo de mera observação. | 9 colunas | migration |
| `business_calendar` | Feriados em que não se conta dia útil no prazo de produção (src/lib/lead-time). Uma linha por data. Sábado e domingo não entram: a biblioteca já os pula. | 4 colunas | migration |
| `cache_entries` | _(sem COMMENT ON TABLE — significado não documentado)_ | 3 colunas | migration |
| `cart_templates` | Modelos pessoais de carrinho que guardam conjuntos de itens em JSONB para reutilização pelo usuário. | 7 colunas | migration |
| `catalog_analytics` | Analytics de eventos do catálogo. event_type válidos: sort, search, click, filter, view, add_to_quote. Expandido 2026-06-12. | 5 colunas | migration |
| `categories` | Árvore hierárquica de categorias (max 6 níveis, auto-referenciada via parent_id). CAMPOS CANÔNICOS: is_active (status), path (materialized path /uuid1/uuid2/), products_count (cache PCA). LEGADOS: active (= is_active), slug (UNIQUE). Dois tipos de raiz: taxonomia canônica (Bar\|Cozinha etc.) e coleções endomarketing (Brindes\|Unimed etc.). | 16 colunas | migration |
| `category_accessory_categories` | Vincula categorias de produtos a categorias de acessórios/embalagens disponíveis. | 11 colunas | migration |
| `category_ancestors` | Closure table (pre-computed ancestor-descendant pairs) derivada do parent_id. FKs: ON DELETE CASCADE (rows auto-removidas ao deletar categoria). Rebuild manual: SELECT * FROM fn_rebuild_category_ancestors(). Corrigido em: 2026-06-23 — FKs NO ACTION → CASCADE. | 3 colunas | migration |
| `category_area_techniques` | Técnicas permitidas em cada local do modelo da categoria. max_width/max_height só quando a técnica tem limite próprio. | 11 colunas | migration |
| `category_attributes` | Atributos customizados por categoria (ex: material_permitido, tamanho_minimo) | 9 colunas | migration |
| `category_colors` | Vínculo N:N entre categorias cliente e grupos de cores | 8 colunas | migration |
| `category_commemorative_dates` | Vincula categorias de produtos às datas comemorativas relevantes. | 10 colunas | migration |
| `category_copywriting_config` | Configuração de copywriting por categoria para geração de descrições com IA | 20 colunas | migration |
| `category_icons` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | migration |
| `category_print_areas` | Modelo de gravação da categoria (R9.1): locais e medida máxima padrão. Categoria-filha sem modelo usa o da mãe (R9.2). | 14 colunas | migration |
| `category_target_audiences` | Vínculos entre categorias e públicos-alvo, com prioridade e relevância configuráveis. | 9 colunas | migration |
| `category_variation_types` | Vincula tipos de variação às categorias. Subcategorias herdam da categoria pai. | 9 colunas | migration |
| `cf_recon.action_log` | Log permanente e imutável de todas as decisões tomadas sobre imagens CF. actor default = claude. Não fazer DELETE nesta tabela — é evidência de auditoria. | 11 colunas | migration |
| `cf_recon.cf_ghost_check_queue` | Fila de verificação de IDs CF suspeitos. 17.834 checked_dead (infer. estatística 325 amostras), 7 false_positive (xbz-15465p-* uploadados APÓS o ghost check). Nenhum ghost_dead tem produto ativo no DB — pure histórico de IDs deletados do CF. | 7 colunas | migration |
| `cf_recon.cf_image` | Mirror completo do Cloudflare Images. 72.079 rows (= public._cf_images_audit). PK = image_id (CF Image ID). Rastreia first_seen_at e last_seen_at por crawl. NOTA: public._cf_images_audit é o espelho em public para JOIN direto em queries operacionais. Sincronização bidirecional realizada em 2026-06-17. | 7 colunas | migration |
| `cf_recon.crawl_run` | Histórico de crawls à API CF. 1 crawl parcial realizado (2026-06-16 23:44 UTC). cf_total_reported=72.086. Crawl completo (~721 páginas) deve rodar periodicamente. | 8 colunas | migration |
| `cf_recon.metric_snapshot` | Snapshots periódicos de métricas de reconciliação CF×DB. Inserir via INSERT ON CONFLICT DO UPDATE por taken_at (aproximado ao dia). | 3 colunas | migration |
| `cf_recon.remediation` | Plano de remediações pendentes. status: open\|in_progress\|done\|cancelled. Linkar às entradas de action_log quando executado. | 8 colunas | migration |
| `cf_recon_inflight` | Mapa request_id->image_id das sondas pg_net em voo (reconciliação CF). | 3 colunas | migration |
| `chave_mestra_alvo` | Declaração deste sistema (E039): qual tabela local é qual entidade do ecossistema. Só esta tabela muda de repo para repo. | 3 colunas | migration |
| `chave_mestra_registro` | Catálogo das chaves do dono (E039). Uma linha por entidade do ecossistema: qual coluna leva a chave, de que tipo e de qual sistema-dono. | 6 colunas | migration |
| `city_whitelist` | Lista de cidades autorizadas para acesso ao sistema. Consumida por fn_check_login_allowed() quando access_security_settings.city_whitelist_enabled = true.  DEPENDENCIA: requer resolucao de IP -> cidade antes de chamar fn_check_login_allowed (p_city). Sem servico de geolocalizacao (ex: ip-api.com), este controle fica inativo mesmo com city_whitelist_enabled = true.  REGRA: tabela vazia + flag ativo = FAIL OPEN (nao bloqueia). Comparacao case-insensitive: upper(city_name) = upper(p_city).  UNIQUE em (city_name, state, country_code) — ja existia. Indice parcial: idx_city_whitelist_active_city. | 7 colunas | migration |
| `classification_audit.category_suggestions` | Evidências detalhadas de candidatos de categoria por produto, incluindo pontuação, quantidade e tokens correspondentes, conflitos de material/tipo e sinais de aprovação automática. É uma trilha de análise; os vínculos efetivos ficam em public.product_category_assignments. | 15 colunas | migration |
| `classify_functions_registry` | LEGADO (catalogado 2026-12-09, mantido, nao apagar): Só o conjunto v2: trigger_auto_classify_product (baseline:74057) e register/enable/disable/get_classify_functions, mais a view vw_classify_functions_status. Nenhuma está em src/, edge ou cron. A função trigger_auto_classify_product não está ligada a trigger… \|\| Anterior: Registro de funções de classificação automática de produtos. Adicionar nova função = INSERT nesta tabela. O trigger lê dinamicamente. Criada em 31/01/2026. | 8 colunas | migration |
| `client_contacts` | _(sem COMMENT ON TABLE — significado não documentado)_ | 11 colunas | migration |
| `client_notes` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | migration |
| `collection_item_reactions` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | migration |
| `collection_items` | Itens de produto guardados em uma coleção. Os campos de produto, cor e preço armazenam valores próprios do item da coleção. | 10 colunas | migration |
| `collection_items_trash` | Lixeira temporária de itens removidos de coleções. Preserva os dados originais do item e a data de remoção/expiração para recuperação conforme a política da aplicação. | 13 colunas | migration |
| `collection_products` | Bridge migration F1 (2026-05-15): tabela necessária para compat com hook useExternalCollections.ts. Em fase posterior decidir se mantém ou consolida com b2b_collection_products (que tem 4433 linhas). | 5 colunas | migration |
| `collections` | Coleções de produtos criadas por usuários, com opções de compartilhamento e associação a clientes. Esta tabela é distinta de public.b2b_collections. | 10 colunas | migration |
| `color_analysis_staging` | _(sem COMMENT ON TABLE — significado não documentado)_ | 1 colunas | migration |
| `color_equivalences` | MANTIDO (catalogado 2026-12-09): De-para entre cor do fornecedor (supplier_colors) e a variação/nuance canônica Promo (color_variations), com qualidade do match, confiança e mapeamento principal. 292 \| Uso: Núcleo do pipeline de cores no banco: fn_match_canonical_color (P3 e P4, baseline:33716+), chamada por trg_auto_resolve_variant_color em product_variants… \|\| Anterior: De-para entre uma cor de fornecedor (supplier_colors) e a variação/nuance canônica Promo. verified/is_active controlam a confiança operacional; is_primary indica o mapeamento principal quando há alternativas. | 16 colunas | migration |
| `color_groups` | Catálogo de grupos cromáticos usado para organizar variações canônicas de cor. color_variations.color_group_id é a referência canônica; group_id permanece como vínculo legado. | 9 colunas | migration |
| `color_nuances` | Vocabulário de nuances de cor associado a grupos/variações canônicas, inclusive para sincronização com enums de cor do Bitrix24. | 8 colunas | migration |
| `color_synonym_map` | MANTIDO (catalogado 2026-12-09): Sinônimos de nome de cor do fornecedor para cor canônica (ex.: Fumê -> Preto, Azul Marinho -> Azul, Bronze -> Prata, Vinho -> Vermelho). 13 linhas, origem xbz_verified e \| Uso: fn_match_canonical_color, passo P3.5 (baseline:33748-33753), usada pelo trigger de variante (baseline:34578, 106370) e por fn_standardize_variant; também… \|\| Anterior: Mapeamento de nomes de cores do fornecedor para color_variations canônico. Usado para corrigir discrepâncias entre como o fornecedor nomeia as cores nas imagens vs como o pipeline de variantes as padroniza. Exemplos: Fumê (XBZ) → Preto, Cinza Claro (XBZ) → Cinza. Alimentado por fn_link_images_to_variants_by_synonym() para backfill do variant_id. | 9 colunas | migration |
| `color_variations` | Catálogo de cores/variações canônicas com nome, hexadecimal, grupo e nuance. Usado por variantes de produto, imagens, equivalências de fornecedor e componentes de kits. | 11 colunas | migration |
| `commemorative_date_colors` | Associa grupos canônicos de cores a datas comemorativas e registra prioridade/score de correspondência para curadoria e campanhas. | 6 colunas | migration |
| `commemorative_date_exclusions` | Exceções que removem um produto ou uma variante da associação automática/manual com uma data comemorativa, com motivo e autoria quando disponíveis. | 7 colunas | migration |
| `commemorative_dates` | Cadastro de datas comemorativas para associar produtos | 24 colunas | migration |
| `companies` | Branding white-label por cliente. Consumida por src/lib/pdf/whitelabel-comparison.ts. | 6 colunas | migration |
| `company_addresses` | _(sem COMMENT ON TABLE — significado não documentado)_ | 18 colunas | migration |
| `company_contacts` | _(sem COMMENT ON TABLE — significado não documentado)_ | 19 colunas | migration |
| `company_email_patterns` | LEGADO (catalogado 2026-12-09, mantido, nao apagar): Ninguém escreve nem lê: sem .from() em src ou edges (só types.ts); única leitura é a view v_top_patterns (baseline:94376-94383), também sem uso (auditoria docs/auditoria-planejado-nao-implementado-2026-11-28/anexo-bruto/bi-inteligencia-relatorios.md:101).… \|\| Anterior: Padrões de endereço de e-mail por domínio de empresa, com confiança, servidor MX, provedor e sinais de domínio catch-all. | 12 colunas | migration |
| `comparison_reactions` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | migration |
| `component_media` | Mídias de componentes de produto, com tipo image/video, URL, título, ordem e indicação de capa. component_id e product_id são identificadores textuais sem FK declarada no schema atual. | 10 colunas | migration |
| `connection_test_history` | Histórico de testes de conectividade de uma external_connection, incluindo latência por fase de rede, resposta HTTP, erro e origem do teste. | 12 colunas | migration |
| `contact_emails` | _(sem COMMENT ON TABLE — significado não documentado)_ | 6 colunas | migration |
| `contact_phones` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | migration |
| `content_articles` | SEO M5 (2026-06-27): Artigos de blog para Topical Authority. Documentada em DOC_MODULO_SEO_COMPLETO.md como "content_articles" mas nunca criada. fix_version: seo_content_articles_v1_20260627 Lovable bot: NÃO alterar constraints de status nem remover RLS policies. | 20 colunas | migration |
| `contratos_produzidos` | _(sem COMMENT ON TABLE — significado não documentado)_ | 5 colunas | migration |
| `conversation_audit_logs` | LEGADO (catalogado 2026-12-09, mantido, nao apagar): Só pela função expert_chat_update_status (baseline:10901-10910) e por policies de conversation_event_history/conversation_delivery_status (baseline:109873, 110235, 110708). Essa função e expert_chat_log_event (baseline:10864) não têm chamador: o chat real usa… \|\| Anterior: Auditoria de sessões de conversa, com usuário, início/fim, estimativa de tokens, estado e metadados do cliente. | 9 colunas | migration |
| `conversation_delivery_status` | _(sem COMMENT ON TABLE — significado não documentado)_ | 5 colunas | migration |
| `conversation_event_history` | LEGADO (catalogado 2026-12-09, mantido, nao apagar): Só a função expert_chat_log_event (baseline:10870), sem chamador em src/edges/crons, e policies que a ligam a conversation_audit_logs (baseline:109872, 110234). O chat atual guarda texto simples em expert_messages (baseline:81212: role, content), sem mídia;… \|\| Anterior: Histórico de eventos multimodais de conversa (texto, imagem, áudio, vídeo, arquivo ou sistema), com payload de mídia, tokens e request_id. | 10 colunas | migration |
| `cotacao_eventos` | Histórico completo de eventos de tracking por cotação. Imutável. | 8 colunas | migration |
| `cotacoes` | Cotações de frete realizadas via painel log.atomicabr.com.br. Auditoria — não deletar. | 19 colunas | migration |
| `cover_finishes` | MANTIDO (catalogado 2026-12-09): Vocabulário de acabamentos de capa de caderno (MATTE, SOFT_TOUCH, GLOSSY, METALLIC, EMBOSSED...). 9 \| Uso: Cron notebook-specs-daily (cron_jobs.json: ’07 05 * * *’, ativo, fn_cron_safe_run -> fn_promote_notebook_specs(p_limit:=300)) -> fn_promote_notebook_specs lê… \|\| Anterior: Vocabulário de acabamentos de capa de cadernos e materiais gráficos. | 8 colunas | migration |
| `cover_materials` | MANTIDO (catalogado 2026-12-09): Vocabulário de materiais de capa de caderno com flag is_eco_friendly. 19 \| Uso: Cron notebook-specs-daily -> fn_promote_notebook_specs (baseline:39081); FK em product_notebook_specs.cover_material_id (baseline:108991); view… \|\| Anterior: Vocabulário de materiais de capa, incluindo indicação de sustentabilidade quando aplicável. | 9 colunas | migration |
| `cover_types` | MANTIDO (catalogado 2026-12-09): Vocabulário de tipos de capa de caderno (dura, flexível etc.). 3 \| Uso: Cron notebook-specs-daily -> fn_promote_notebook_specs (baseline:39080); FK em product_notebook_specs.cover_type_id (baseline:108996); view… \|\| Anterior: Vocabulário de tipos de capa utilizados nas especificações de cadernos e materiais gráficos. | 8 colunas | migration |
| `crm_callback_events` | Auditoria + chave de idempotência dos callbacks recebidos do CRM Promo Champions V2 via edge function receive-crm-callback. | 9 colunas | migration |
| `cron.job` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | migration |
| `cron.job_run_details` | _(sem COMMENT ON TABLE — significado não documentado)_ | 6 colunas | migration |
| `cron_job_timeout_map` | Mapa de timeout operacional por nome de job pg_cron, com duração máxima em segundos e descrição. | 3 colunas | migration |
| `cron_watchdog_log` | Auditoria de sessões/job queries terminadas pelo watchdog, incluindo PID, job, duração e trecho de consulta para investigação. | 7 colunas | migration |
| `custom_kits` | Kits montados por usuários, com estado de rascunho, itens, embalagem, personalização e preço agregado. kit_variants guarda alternativas nomeadas do kit; itens/componentes de catálogo são modelados separadamente. Schema consolidado na Wave 3.3.A. | 19 colunas | migration |
| `dashboard_insights_cache` | MANTIDO (catalogado 2026-12-09): Cache por usuário/função/cache_key das respostas de insights de IA (payload, modelo, duração, expira em 6h), para não repetir chamadas de IA \| Uso: Acesso é pela view de compatibilidade ai_insights_cache (baseline:78575-78585): edge supabase/functions/market-intelligence-insights/index.ts:275 (leitura) e… \|\| Anterior: Cache de respostas/insights de dashboard por usuário, função e cache_key, com modelo, duração e expiração. O payload é transitório e pode ser regenerado. | 11 colunas | migration |
| `db_connection_snapshots` | Snapshots de utilização de conexões do banco, incluindo conexões totais/ativas, transações ociosas, limite e percentual de uso; top_users guarda agregados de diagnóstico. | 9 colunas | migration |
| `device_login_notifications` | Notificações de login em novo dispositivo/IP. Escrita: edge detect-new-device (service_role). Leitura: dono via RLS. Consumida em realtime por usePushNotifications. | 8 colunas | migration |
| `discount_approval_audit` | Trilha de auditoria de aprovações de desconto. Reconciliada em 2026-06-25  | 13 colunas | migration |
| `discount_approval_requests` | Workflow de aprovação de desconto acima do limite. Vendedor solicita, supervisor+ aprova/rejeita. Schema oficial extraído de useDiscountApproval.ts. | 6 colunas | migration |
| `e2e_cleanup_audit` | created_by=20261108001500_reconcile_e2e_cleanup_audit; append-only Edge cleanup audit | 15 colunas | migration |
| `e2e_cleanup_rate_limit` | Rate limit interno do edge e2e-cleanup. Acesso exclusivo via service_role / RPC SECURITY DEFINER. Policies explícitas negam anon/authenticated por defesa em profundidade. | 4 colunas | migration |
| `eco_material_config` | Lista de materiais considerados ecológicos para auto-link com categoria Ecologia e Dia do Meio Ambiente | 5 colunas | migration |
| `edge_function_invocations` | Logs de invocações de edge functions. Edges escrevem via service_role. NÃO inserir secrets/auth headers em request_metadata. Cleanup periódico via purge_edge_invocations_old() ou cron job. | 11 colunas | migration |
| `edge_rate_limits` | MANTIDO (catalogado 2026-12-09): Contadores de rate limit por chave e janela para edge functions (contagem + reset_at), com limpeza horária. 0 linhas no instante da amostra porque são apagadas ao \| Uso: RPC check_edge_rate_limit (baseline:2547-2570) chamada por supabase/functions/_shared/rate-limiter.ts:33 (RateLimiter, usado por várias edges, ex.… \|\| Anterior: Migrado do Lovable em 2026-05-22 (Lote B). Rate limit transitório (chave -> contador + reset_at). Dados NÃO migrados (transitórios). | 5 colunas | migration |
| `enriched_contacts` | LEGADO (catalogado 2026-12-09, mantido, nao apagar): Ninguém no app: 0 ocorrências em src/ e supabase/functions. Só a função li_upsert_enriched_contact (baseline:65206, sem chamador no repo, grant a service_role), o trigger trg_ec_updated_at (baseline:106569) e as views v_needs_enrichment/v_enrichment_stats. A… \|\| Anterior: Cadastro enriquecido de contatos profissionais, com perfis, e-mails/telefones, confiança e origem dos dados. Contém dados pessoais; aplicar políticas de acesso e retenção apropriadas. | 38 colunas | migration |
| `enrichment_log` | LEGADO (catalogado 2026-12-09, mantido, nao apagar): Nenhum. 0 ocorrências em src/ e edges; nenhum trigger nem cron. Só a view v_monthly_costs a lê (baseline:92438), e essa view também não é usada. A policy li_deny_anon bloqueia authenticated e anon \|\| Anterior: Histórico de tentativas de enriquecimento de contatos, incluindo provedor, nível, sucesso, dados encontrados, erros, créditos/custo e duração. | 11 colunas | migration |
| `entity_versions` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | migration |
| `evento_destinos` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | migration |
| `evento_inbox` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | migration |
| `evento_inbox_erros` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | migration |
| `evento_publicacao_falha` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | migration |
| `expert_conversations` | Conversas do módulo Expert associadas a um vendedor e, opcionalmente, a um cliente; guarda título e timestamps. | 6 colunas | migration |
| `expert_messages` | Mensagens ordenadas de uma conversa Expert, com papel do emissor, conteúdo e timestamp. | 5 colunas | migration |
| `external_connections` | Cadastro de conexões a serviços externos, com tipo, configuração não secreta, referências a secrets e estado do último teste. Segredos devem permanecer no cofre/armazenamento de secrets. | 14 colunas | migration |
| `external_connections_sync_log` | Histórico de execuções de sincronização de conexões externas, com tipo, estado, contagens, duração e metadados/erro. Não armazena credenciais. | 13 colunas | migration |
| `favorite_item_reactions` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | migration |
| `favorite_items` | Produtos salvos em listas de favoritos, com variante opcional, snapshot de atributos, anotação, preço observado e posição. A propriedade da lista define o escopo de acesso. | 11 colunas | migration |
| `favorite_items_trash` | Lixeira temporária de itens removidos de favoritos, preservando snapshot e dados de ordenação para possível restauração até expires_at. | 11 colunas | migration |
| `favorite_lists` | Listas de favoritos por usuário. Cada user tem 1 lista default automática (criada via ensure_default_favorite_list). Suporta compartilhamento via shared_token com TTL. | 15 colunas | migration |
| `feature_flags` | _(sem COMMENT ON TABLE — significado não documentado)_ | 3 colunas | migration |
| `feminine_color_config` | MANTIDO (catalogado 2026-12-09): Lista de grupos de cor tratados como ’femininas’ (hoje Rosa e Roxo, ativas). Alimenta a marcação automática de público-alvo ’feminino’ e de datas comemorativas dos \| Uso: Gatilho trg_auto_link_feminine_color em product_variants (baseline:106354) → fn_auto_link_feminine_color, que faz SELECT na tabela (baseline:16724). Também… \|\| Anterior: Lista de grupos de cores consideradas femininas para auto-link com target_audience e datas comemorativas | 5 colunas | migration |
| `file_scan_logs` | Auditoria de scans VirusTotal em uploads. user_id obrigatório (manifest edge secure-upload). | 8 colunas | migration |
| `follow_up_reminders` | Lembretes de acompanhamento vinculados a uma cotação, com responsável, data agendada, tipo e estado de envio/conclusão. | 9 colunas | migration |
| `freight_settings` | Parâmetros globais do cálculo de frete (linha única). Lidos pelo motor em src/lib/freight; alterados só por admin em /admin/frete. | 9 colunas | migration |
| `frontend_telemetry` | ATENCAO: Auditoria 20260602 - user_id = NULL em 100% dos registros. Bug de instrumentacao no frontend. | 10 colunas | migration |
| `future_stock_entries` | _(sem COMMENT ON TABLE — significado não documentado)_ | 21 colunas | migration |
| `generated_mockups` | Resultados individuais de geração de mockup, com imagem, parâmetros de produto/área/técnica, custo, qualidade e estado de aprovação. | 21 colunas | migration |
| `geo_allowed_countries` | Lista de países permitidos para regras de controle geográfico, identificados por código ISO e com estado ativo/inativo. | 6 colunas | migration |
| `hardening_health_snapshots` | Snapshots do resultado de verificações de hardening, com pontuação, falhas e detalhes JSON para acompanhar a postura de segurança ao longo do tempo. | 7 colunas | migration |
| `image_backfill_queue` | Fila de backfill de metadados (blurhash, hash, dims, file_size, reupload). 2026-06-17 — Claude. | 14 colunas | migration |
| `image_types` | MANTIDO (catalogado 2026-12-09): Dicionário dos 18 tipos de imagem de produto (código, nome, se é específico de cor, se aparece na galeria ou no simulador, se é interna). Base da classificação automática e das estatísticas de \| Uso: É lida por muitas funções, gatilhos, views e uma matview, sem precisar de front: fn_auto_classify_product_image (baseline:16120), fn_sync_image_type_code… \|\| Anterior: Vocabulário oficial de tipos semânticos de imagem da Promo Brindes. Esta tabela é o DICIONÁRIO que classifica cada foto em product_images. Pense nela como um enum gerenciável: em vez de hardcodar 'main', 'gallery' etc. no app, cada tipo é um registro com metadados que controlam comportamento no frontend e no pipeline.  ━━━ O QUE É ━━━ 18 tipos cadastrados (jun/2026). Exemplos:   main     → foto principal/capa do produto na cor selecionada   gallery  → ângulos extras (d2, d3...) sem cor específica   set      → foto mostrando todas as cores disponíveis juntas   location → foto indicando ONDE no produto a gravação vai   area     → diagrama técnico da área de gravação com dimensões   component→ peça isolada do produto (ex: tampa de caneta)   logo     → produto COM logotipo do cliente já aplicado  ━━━ COMO FUNCIONA ━━━ 1. Cada registro define metadados que controlam exibição e pipeline:      display_priority → ordem na galeria (10=main vai primeiro, 99=other vai por último)      show_in_gallery  → FALSE para tipos internos (mockup, thumbnail) — não aparecem no front      is_color_specific→ TRUE = imagem varia por cor; FALSE = é genérica (mesma para todas as cores)      is_primary_candidate→ TRUE = pode ser is_primary=true em product_images  2. A coluna code é a chave funcional — é o que o pipeline, triggers e funções usam.    O id UUID é usado como FK em product_images.image_type_id e supplier_image_suffix_mappings.image_type_id.  3. A tabela é relativamente estática. Novos tipos são raros e exigem:    a) INSERT em image_types    b) UPDATE do CHECK CONSTRAINT em product_images.image_type (alerta via trg_image_types_check_reminder)    c) Atualizar fn_image_types_check_constraint_reminder com o novo code na lista  ━━━ COM QUEM CONVIVE ━━━   product_images              → image_type_id FK, image_type varchar (dual-column, sempre em sync)   supplier_image_suffix_mappings → image_type_id FK (DE-PARA: sufixo do supplier → tipo interno)   vw_image_type_coherence     → monitor de divergência entre os dois campos   vw_image_type_dropblockers  → lista tudo que bloqueia DROP COLUMN de image_type   fn_auto_classify_product_image → hardcoda os UUIDs desta tabela no código   fn_sync_image_type_code     → consulta esta tabela para sincronizar os dois campos  ━━━ COMO RECUPERAR QUANDO TRAVA ━━━   -- Checar divergências entre image_type varchar e image_type_id FK:   SELECT * FROM vw_image_type_coherence;    -- Reconstruir sincronização manual de toda a tabela product_images:   UPDATE product_images pi   SET image_type = it.code   FROM image_types it WHERE it.id = pi.image_type_id   AND pi.image_type != it.code;    -- Ver quem usa este vocabulary além do DB:   SELECT * FROM vw_image_type_dropblockers;  ━━━ O QUE FOI CORRIGIDO ━━━   2026-06-17: Adicionado trigger trg_image_types_check_reminder (AFTER INSERT/UPDATE OF code)   → emite RAISE WARNING quando novo tipo é inserido mas não está no CHECK CONSTRAINT   de product_images.image_type — previne silenciosamente a divergência CHECK vs FK. | 21 colunas | migration |
| `import_pipeline_steps` | MANTIDO (catalogado 2026-12-09): Roteiro de 50 etapas da importação inicial do pipeline Medallion, com status por etapa: 37 done (última conclusão em 2026-03-01) e 13 skipped. É histórico de uma carga já \| Uso: Indiretamente na tela: o card MedallionPipelineCard em /system/status (src/hooks/admin/useMedallionHealth.ts:21, RPC fn_dev_medallion_health) lê a view… \|\| Anterior: Catálogo/estado das etapas do pipeline de importação, incluindo dependências, status, execução e resultado. etapa identifica a ordem lógica; resultado e error_message guardam evidências da execução. | 14 colunas | migration |
| `import_staging_images` | _(sem COMMENT ON TABLE — significado não documentado)_ | 1 colunas | migration |
| `inbound_webhook_endpoints` | Wave 3.3.C.2 2026-05-22: unificado HMAC+api-key. 2 endpoints migrados do Lovable (created_by NULL, original guardado em metadata). | 7 colunas | migration |
| `inbound_webhook_events` | Eventos recebidos por endpoints de webhook. Guarda payload/headers, validade da assinatura, processamento, resultado/erro e chave de idempotência; proteger payloads que possam conter dados pessoais ou segredos. | 11 colunas | migration |
| `included_packaging_print_areas` | Áreas de gravação das embalagens ORIGINAIS/inclusas (product_included_packagings). Dimensões de área em MM (padrão de gravação). Análogo a kit_component_print_areas. | 15 colunas | migration |
| `included_packaging_techniques` | Técnicas de personalização permitidas em embalagens ORIGINAIS/inclusas, com custos. FK opcional para personalization_techniques. | 16 colunas | migration |
| `ingestion_run_log` | MANTIDO (catalogado 2026-12-09): Registro de cada corrida de ingestão de fornecedor (abertura e fechamento, contagens, amostras de erro). Tem 102 corridas, todas do STRICKER: 92 ok, 8 ok_com_erros, 1 failed, 2 ’running’ antigas… \| Uso: Escrita pelos fluxos externos de ingestão (n8n, service_role) via fn_ingestion_run_open/close (baseline:31933,31961) e fn_ingest_bronze_batch. Sem chamador em… \|\| Anterior: Registro de execução por feed e fornecedor, com run_id, duração, contagens fetched/upserted/skipped/errors, estado e amostras de erro. | 14 colunas | migration |
| `integration_credentials` | Referências e valores de credenciais de integrações externas, com provedor, tipo, estado, expiração e auditoria de atualização. Nunca inserir valores secretos em comentários, logs ou metadados de documentação; restringir o acesso ao mecanismo de secrets/roles apropriado. | 9 colunas | migration |
| `ip_access_control` | Regras globais de allow/block por endereço IP, com motivo, expiração e autoria. Não confundir com allowlists de usuário ou de país. | 8 colunas | migration |
| `ip_whitelist` | Lista de IPs autorizados para acesso ao sistema. Consumida por fn_check_login_allowed() quando access_security_settings.ip_whitelist_enabled = true.  REGRA: se esta tabela estiver VAZIA e o flag estiver ativo, fn_check_login_allowed aplica FAIL OPEN (nao bloqueia ninguem) para evitar lockout acidental de todos os usuarios.  Populate com os IPs fixos dos usuarios admin/dev antes de ativar ip_whitelist_enabled = true na tabela access_security_settings.  Indice parcial: idx_ip_whitelist_active_ip (is_active=true). UNIQUE constraint em ip_address (ja existia). | 6 colunas | migration |
| `kill_switch_hits` | Telemetria de hits do kill-switch (front-end e back-end). Sem PII. Permite decidir quando é seguro desligar definitivamente uma função descontinuada. Rotação semanal via cron — ver kill_switch_hits_purge_weekly. | 8 colunas | migration |
| `kit_collaborators` | Permissões de colaboração por usuário em um kit customizado, incluindo nível view/edit, convite e autor do convite. | 8 colunas | migration |
| `kit_comments` | Comentários em kits customizados, com encadeamento opcional por parent_id e âncora opcional para um item. resolved marca se a discussão foi resolvida. | 9 colunas | migration |
| `kit_component_enrichment_raw` | MANTIDO (catalogado 2026-12-09): Camada bruta (staging) de medidas de peças de kit extraídas de textos e do Bronze dos fornecedores antes de padronizar. 6.819 linhas, todas processed=true, última importação em \| Uso: Cadeia de banco, sem front. O cron kit-enrich-daily → fn_enrich_kits_daily (baseline:23500-23530) → fn_extract_kit_dims_from_{spot,somarcas,xbz}_bronze… \|\| Anterior: BRONZE: Recebe dados brutos de dimensões físicas de componentes de kits.    Qualquer fonte deposita aqui sem validação prévia.    Processado por fn_standardize_kit_component() → kit_component_padronizacao. | 22 colunas | migration |
| `kit_component_ficha_staging` | Staging do parse da ficha tecnica (PDF XBZ). O job de ingestao (n8n/edge) insere 1 linha por peca; fn_promote_kit_ficha_staging casa cada peca ao componente e grava medida REAL respeitando procedencia. | 20 colunas | migration |
| `kit_component_padronizacao` | MANTIDO (catalogado 2026-12-09): Camada prata de peças de kit padronizadas (tipo, dimensões, forma, material e confiança) antes de promover ao ouro (product_kit_components). 6.819 linhas, todas ’promoted’, última atualização em… \| Uso: Ativa por cron: kit-component-auto-approve → fn_kit_auto_approve_high_confidence (baseline:32225, aprova se confiança ≥ 0,70) e kit-component-auto-promote →… \|\| Anterior: PRATA: Dimensões físicas padronizadas de componentes de kits.    Alimentada a partir de kit_component_enrichment_raw via fn_standardize_kit_component().    Requer aprovação (padronizacao_status=approved) antes de promover ao gold.    Campos length/width/height/diameter/circumference = dimensões do ITEM.    Campos pkg_* = dimensões da EMBALAGEM (quando is_packaging=TRUE). | 41 colunas | migration |
| `kit_component_types` | Tipos padronizados de componentes para kits (faca, garfo, tábua, estojo, etc) | 18 colunas | migration |
| `kit_component_variant_skus` | Identidade materializada de cada componente POR VARIANTE de kit. component_sku = SKU_variante-slot (ex.: 18891A-PRE-K1).  | 16 colunas | migration |
| `kit_ficha_session_log` | Auditoria da sessao de decomposicao/criacao de kits via ficha tecnica XBZ (medidas reais buscadas do Postgres). Base para revert reversivel. | 8 colunas | migration |
| `kit_quote_requests` | Idempotency ledger for authenticated Kit Maker quote submissions. | 5 colunas | migration |
| `kit_save_requests` | MANTIDO (catalogado 2026-12-09): Ledger de idempotência do salvamento de kit: grava request_id, usuário e kit para um duplo clique ou reenvio não duplicar. Tem 12 linhas, última em 2026-12-03, ou seja, em uso \| Uso: RPC save_custom_kit_atomic (baseline:71611 lê, 71691 grava), chamada pelo front em src/lib/kit-builder/persistence.ts:199. Cron ativo purge-kit-save-requests… \|\| Anterior: Ledger de idempotência de salvamento de kits por request_id, registrando usuário, kit persistido e data da solicitação. | 4 colunas | migration |
| `kit_share_tokens` | LEGADO (catalogado 2026-12-09, mantido, nao apagar): Nenhum no app (0 ocorrências em src/ e edges). No banco: record_public_token_failure expira tokens ativos (baseline:69756) e os gatilhos trg_owner__kit_share_tokens__seller_id, trg_validate_kit_share_token_status e trg_dispatch_webhook_kit_share… \|\| Anterior: Migrado do Lovable em 2026-05-22 (Lote C). Tokens públicos de compartilhamento de kits customizados. | 11 colunas | migration |
| `kit_templates` | Templates curados de kits. Vendedor clona via increment_kit_template_usage RPC. Schema extraído de useKitTemplates.ts. | 18 colunas | migration |
| `kit_typical_dims` | MANTIDO (catalogado 2026-12-09): Medidas e peso típicos por tipo de peça (87 linhas), usados como estimativa quando o fornecedor não informa \| Uso: Cron ativo kit-enrich-daily → fn_enrich_kits_daily faz UPDATE ... FROM kit_typical_dims (baseline:23547) com enrichment_source=’estimated_typical_dims’ e… \|\| Anterior: Dimensões e peso típicos por tipo de componente de kit, com intervalos de referência e notas para apoiar validação/enriquecimento; não são medidas confirmadas de um componente específico. | 15 colunas | migration |
| `kit_variants` | Variações nomeadas de um kit mestre, com snapshots de caixa/itens/personalização, quantidade, preço e ordenação próprios. | 11 colunas | migration |
| `login_attempts` | Tabela legada com 203 registros. auth_login_attempts e a versao mais nova (campo metadata adicional) mas esta vazia. Consolidacao pendente. | 9 colunas | migration |
| `magazine_duplicate_requests` | Ledger de idempotência para pedidos de duplicação de revistas. A chave composta por ator e idempotency_key impede cópias duplicadas e relaciona origem/edição solicitada ao novo registro. | 8 colunas | migration |
| `magazine_items` | Produtos incluídos em uma revista, com posição/página, variante de cor opcional, snapshot do produto e overrides específicos da publicação. | 10 colunas | migration |
| `magazine_public_reactions` | Reações de visitantes a uma revista pública, página ou item, identificadas por fingerprint e hash de IP para reduzir duplicidade e exposição de dados. | 8 colunas | migration |
| `magazine_public_view_events` | Eventos particionados de visualização de revistas públicas. Guarda hashes de token/IP/agente, página, sessão e referer host; usar a tabela pai para consultas unificadas. | 9 colunas | migration |
| `magazine_public_view_events_2026_07` | Partição mensal de 2026-07 da tabela public.magazine_public_view_events. Os eventos armazenam hashes e metadados de visualização pública; consultar a tabela pai para buscas unificadas. | 9 colunas | migration |
| `magazine_public_view_events_2026_08` | Partição mensal de 2026-08 da tabela public.magazine_public_view_events. Os eventos armazenam hashes e metadados de visualização pública; consultar a tabela pai para buscas unificadas. | 9 colunas | migration |
| `magazine_public_view_events_2026_09` | Partição mensal de 2026-09 da tabela public.magazine_public_view_events. Os eventos armazenam hashes e metadados de visualização pública; consultar a tabela pai para buscas unificadas. | 9 colunas | migration |
| `magazine_public_view_events_2026_10` | Partição mensal de 2026-10 da tabela public.magazine_public_view_events. Os eventos armazenam hashes e metadados de visualização pública; consultar a tabela pai para buscas unificadas. | 9 colunas | migration |
| `magazine_public_view_events_2026_11` | Partição mensal de 2026-11 da tabela public.magazine_public_view_events. Os eventos armazenam hashes e metadados de visualização pública; consultar a tabela pai para buscas unificadas. | 9 colunas | migration |
| `magazine_public_view_events_2026_12` | Partição mensal de 2026-12 da tabela public.magazine_public_view_events. Os eventos armazenam hashes e metadados de visualização pública; consultar a tabela pai para buscas unificadas. | 9 colunas | migration |
| `magazine_public_view_events_2027_01` | Partição mensal de 2027-01 da tabela public.magazine_public_view_events. Os eventos armazenam hashes e metadados de visualização pública; consultar a tabela pai para buscas unificadas. | 9 colunas | migration |
| `magazine_public_view_events_2027_02` | Partição mensal de 2027-02 da tabela public.magazine_public_view_events. Os eventos armazenam hashes e metadados de visualização pública; consultar a tabela pai para buscas unificadas. | 9 colunas | migration |
| `magazine_public_view_events_2027_03` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | migration |
| `magazine_public_view_events_default` | Partição DEFAULT da tabela public.magazine_public_view_events para datas fora das partições mensais existentes. | 9 colunas | migration |
| `magazine_reader_state` | Estado de leitura de um visitante para uma revista compartilhada, associado ao hash do token e fingerprint; armazena última página e bookmarks sem guardar o token público em claro. | 8 colunas | migration |
| `magazine_templates` | Templates personalizados de revista pertencentes a um usuário e opcionalmente compartilhados na organização; preserva branding e configurações de conteúdo. | 10 colunas | migration |
| `magazine_templates_catalog` | MANTIDO (catalogado 2026-12-09): Lista dos 12 templates de revista válidos (família visual e produtos por página). O banco usa a lista para recusar template_id \| Uso: RPCs magazine_create_v2 (baseline:65922), magazine_import_local_v2 (:66369) e magazine_update_metadata_v2 (:67157). As duas primeiras são chamadas por… \|\| Anterior: Catálogo de templates de revista disponíveis, com família visual, quantidade de produtos por página e estado ativo. | 1 colunas | migration |
| `magazine_view_rollup_watermark` | Singleton. Marca d'água do rollup de view_count. Garante exactly-once entre o cron horário e o nightly. | 2 colunas | migration |
| `magazines` | Cabeçalho de revistas/catálogos comerciais. Guarda proprietário/organização, branding, opções de conteúdo, template, publicação/arquivamento, token público e controle de edição concorrente. | 17 colunas | migration |
| `magic_up_brand_kits` | Configurações de identidade de marca para campanhas Magic Up: logos, cores, tom, estilo e vocabulário obrigatório/proibido. | 15 colunas | migration |
| `magic_up_campaigns` | Briefings de campanhas Magic Up por usuário/cliente, incluindo objetivo, canal, público, tom, CTA, ocasião e estado. | 15 colunas | migration |
| `magic_up_comments` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | migration |
| `magic_up_generations` | Gerações de conteúdo/imagem Magic Up, com prompt, produto, canal, modelo, resultado, qualidade, status, tags e metadados. | 10 colunas | migration |
| `magic_up_public_shares` | _(sem COMMENT ON TABLE — significado não documentado)_ | 12 colunas | migration |
| `magic_up_reactions` | Reações de usuários a gerações Magic Up, com tipo de reação e metadados técnicos de origem. | 7 colunas | migration |
| `markup_configurations` | Configurações de markup por nível hierárquico (SKU > Produto > Categoria > Fornecedor > Geral) | 13 colunas | migration |
| `material_equivalences` | MANTIDO (catalogado 2026-12-09): De-para entre o material que o fornecedor manda e o catálogo Promo (grupo, tipo ou variação). Alimenta o vínculo automático dos materiais dos \| Uso: Funções do banco, sem acesso direto do app. fn_link_product_materials (baseline:32963) roda no gatilho trg_product_automation (baseline:106960, via… \|\| Anterior: De-para entre um material recebido de fornecedor e o catálogo Promo de grupos, tipos ou variações. match_level indica o nível do mapeamento e match_quality/confidence_score registram sua qualidade. | 11 colunas | migration |
| `material_groups` | Grupos de materiais para categorização (Metais, Plásticos, Tecidos, etc). Suporta multi-tenancy via organization_id. | 11 colunas | migration |
| `material_types` | Catálogo canônico de materiais, organizado por material_groups. Referenciado por relações de materiais de produtos e por componentes de kits. | 11 colunas | migration |
| `material_variations` | MANTIDO (catalogado 2026-12-09): Nível mais fino da taxonomia de material (variação ou especificação de um tipo, por exemplo uma liga ou acabamento), com specifications em \| Uso: Nenhum uso funcional. Só é citada na lista de tabelas do banco externo (src/lib/external-db/tables.ts:49 e rest-native.ts:61, que são whitelist, não .from… \|\| Anterior: Variações ou especificações de um tipo de material. type_id identifica o material-pai; specifications guarda propriedades estruturadas específicas da variação. | 11 colunas | migration |
| `mcp_access_violations` | Eventos de violações de autorização MCP, com operação, origem, chave-alvo e contexto técnico para investigação. | 11 colunas | migration |
| `mcp_api_keys` | Registro de chaves de API MCP com hash, prefixo, escopos, expiração, revogação e rotação. A chave secreta em si não deve ser armazenada nesta tabela nem compartilhada em logs. | 13 colunas | migration |
| `mcp_full_grantors` | Whitelist explícita de admins autorizados a emitir/escalar chaves MCP com escopo "*" (Full Access). | 4 colunas | migration |
| `mcp_key_auto_revocations` | Auditoria de revogações automáticas de chaves MCP, indicando chave, criador, origem e motivo da revogação. | 7 colunas | migration |
| `mcp_kv` | MANTIDO (catalogado 2026-12-09): Armazém chave-valor interno do gateway MCP (guarda credencial de terceiro, hoje a chave ’higgsfield_creds’) com trava temporária \| Uso: Só pelas RPCs mcp_kv_get, mcp_kv_set e mcp_kv_try_lock (baseline:67726-67780), que exigem segredo conferido por mcp_kv_check_secret contra o Vault… \|\| Anterior: Armazenamento key/value interno do MCP em JSONB, com timestamp de atualização e lock_until para coordenação temporária. | 4 colunas | migration |
| `mcp_sessions` | Sessoes de portais externos usadas por MCPs (cookie + auto-refresh). | 6 colunas | migration |
| `medallion_coverage_snapshots` | Snapshots de cobertura de enriquecimento por fornecedor e camada Bronze/Silver/Gold, incluindo percentuais de atributos preenchidos para acompanhar a qualidade do pipeline. | 13 colunas | migration |
| `mfa_exemptions` | Usuários supervisor+ que ainda não cadastraram MFA e por isso continuam  | 4 colunas | migration |
| `mockup_approval_links` | Links tokenizados para revisão/aprovação de um job de mockup por cliente, com validade, limites de uso, acessos e decisão. | 11 colunas | migration |
| `mockup_credit_transactions` | MANTIDO (catalogado 2026-12-09): Livro-razão dos créditos de mockup (bônus, cobrança, estorno, compra) com saldo antes e \| Uso: Só a função de gatilho charge_mockup_credits_for_job (baseline:2429-2435), que depende de mockup_generation_jobs, vazia e nunca inserida pelo app. Sem .from em… \|\| Anterior: Livro-razão de créditos de mockup: concessões, cobranças, reembolsos e compras, com saldo antes/depois e referência opcional ao job/mockup. | 12 colunas | migration |
| `mockup_credits` | MANTIDO (catalogado 2026-12-09): Conta de créditos (em R) por usuário para pagar geração de mockup por IA, com saldo e limites diário e \| Uso: Só o gatilho trg_mgj_charge_credits (baseline:106740, função charge_mockup_credits_for_job :2399) e a RPC reset_mockup_credit_limits (:70831), nenhuma com… \|\| Anterior: Saldo e limites de créditos de geração de mockup por usuário, incluindo acumulados de ganhos, gastos e consumo por período. | 13 colunas | migration |
| `mockup_drafts` | Estado salvo de um rascunho de mockup por usuário e draft_key, incluindo produto, cliente, técnica, áreas e dados de logo. | 13 colunas | migration |
| … +684 linhas — lista completa em `context.json` | | | |

## Dados de referência (seed — planos, categorias, perfis fixos)

| Tabela | Colunas | Valores | Origem |
|---|---|---|---|
| `categories` | `name, slug, description, display_order, is_active` | `('Canecas', 'canecas', 'Canecas personalizadas de diversos materiais', 1, true), ('Camisetas', 'camisetas', 'Camisetas e vestuário personalizado', 2, true), ('Bonés', 'bones', 'Bonés e chapéus personalizados', 3, true), ('Squeezes', 'squeezes', 'Garrafas e squeezes personalizados', 4, true), ('Pen Drives', 'pen-drives', 'Pen drives e dispositivos USB personalizados', 5, true), ('Cadernos', 'cadern …` | `supabase/migrations/20250103030000_seed_final.sql` |
| `personalization_techniques` | `name, code, description, prompt_suffix, requires_color_count, base_cost_multiplier, is_active` | `( 'Bordado', 'embroidery', 'Técnica de bordado tradicional com fios coloridos', 'com bordado de alta qualidade, mostrando os detalhes das linhas e textura do bordado', true, 1.5, true ), ( 'Silk Screen', 'silk', 'Serigrafia tradicional, ideal para grandes volumes', 'com serigrafia nítida e uniforme, mostrando a qualidade da impressão', true, 1.0, true ), ( 'DTF (Direct to Film)', 'dtf', 'Impressão …` | `supabase/migrations/20250103030000_seed_final.sql` |
| `feature_flags` | `flag_name, is_enabled, description, rollout_percentage` | `('enable_ai_mockups', true, 'Habilita geração de mockups com IA', 100), ('enable_public_approval', true, 'Habilita aprovação pública de orçamentos', 100), ('enable_bitrix_sync', true, 'Habilita sincronização com Bitrix24', 100), ('enable_analytics', true, 'Habilita tracking de analytics', 100), ('enable_notifications', true, 'Habilita sistema de notificações', 100), ('enable_favorites', true, 'Hab …` | `supabase/migrations/20250103030000_seed_final.sql` |
| `system_settings` | `setting_key, setting_value, description, is_public` | `('company_name', '"Pink e Cerébro"', 'Nome da empresa', true), ('company_email', '"contato@pinkcerebro.com.br"', 'Email de contato', true), ('company_phone', '"+55 11 99999-9999"', 'Telefone de contato', true), ('max_quote_items', '50', 'Máximo de itens por orçamento', false), ('max_mockups_per_job', '20', 'Máximo de mockups por job', false), ('default_quote_validity_days', '30', 'Validade padrão …` | `supabase/migrations/20250103030000_seed_final.sql` |
| `notification_templates` | `code, name, subject, body_template, variables, is_active` | `( 'quote_approved', 'Orçamento Aprovado', 'Orçamento {{quote_number}} aprovado!', 'Parabéns! O cliente aprovou o orçamento {{quote_number}} no valor de {{total}}.', '["quote_number", "total", "client_name"]', true ), ( 'new_order', 'Novo Pedido', 'Novo pedido {{order_number}}', 'Um novo pedido {{order_number}} foi criado no valor de {{total}}.', '["order_number", "total", "client_name"]', true ), …` | `supabase/migrations/20250103030000_seed_final.sql` |
| `categories` | `name, slug, description, display_order, is_active` | `('Canecas', 'canecas', 'Canecas personalizadas de diversos materiais', 1, true), ('Camisetas', 'camisetas', 'Camisetas e vestuário personalizado', 2, true), ('Bonés', 'bones', 'Bonés e chapéus personalizados', 3, true), ('Squeezes', 'squeezes', 'Garrafas e squeezes personalizados', 4, true), ('Pen Drives', 'pen-drives', 'Pen drives e dispositivos USB personalizados', 5, true), ('Cadernos', 'cadern …` | `supabase/migrations/20250103130000_seed_data.sql` |
| `personalization_techniques` | `name, code, description, prompt_suffix, requires_color_count, base_cost_multiplier, is_active` | `( 'Bordado', 'embroidery', 'Técnica de bordado tradicional com fios coloridos', 'com bordado de alta qualidade, mostrando os detalhes das linhas e textura do bordado', true, 1.5, true ), ( 'Silk Screen', 'silk', 'Serigrafia tradicional, ideal para grandes volumes', 'com serigrafia nítida e uniforme, mostrando a qualidade da impressão', true, 1.0, true ), ( 'DTF (Direct to Film)', 'dtf', 'Impressão …` | `supabase/migrations/20250103130000_seed_data.sql` |
| `achievements` | `code, name, description, icon, points_reward, category, is_active` | `('first_sale', 'Primeira Venda', 'Fechou sua primeira venda!', '🎉', 100, 'sales', true), ('sales_10', '10 Vendas', 'Alcançou 10 vendas!', '🎯', 250, 'sales', true), ('sales_50', '50 Vendas', 'Alcançou 50 vendas!', '🌟', 500, 'sales', true), ('sales_100', '100 Vendas', 'Alcançou 100 vendas!', '🏆', 1000, 'sales', true), ('sales_10k', 'Venda 10k', 'Fechou uma venda acima de R$ 10.000!', '💰', 500, 'sale …` | `supabase/migrations/20250103130000_seed_data.sql` |
| `rewards` | `name, description, points_cost, stock_quantity, is_active, category` | `('Vale Café', 'Vale para um café no Starbucks', 500, 100, true, 'food'), ('Vale Lanche', 'Vale para lanche no McDonald''s', 800, 100, true, 'food'), ('Chocolate Premium', 'Caixa de chocolates finos', 600, 50, true, 'food'), ('Fone Bluetooth', 'Fone de ouvido Bluetooth JBL', 3000, 20, true, 'tech'), ('Mouse Gamer', 'Mouse Gamer RGB', 2500, 20, true, 'tech'), ('Teclado Mecânico', 'Teclado Mecânico R …` | `supabase/migrations/20250103130000_seed_data.sql` |
| `feature_flags` | `flag_name, is_enabled, description, rollout_percentage` | `('enable_ai_mockups', true, 'Habilita geração de mockups com IA', 100), ('enable_gamification', true, 'Habilita sistema de gamificação', 100), ('enable_public_approval', true, 'Habilita aprovação pública de orçamentos', 100), ('enable_bitrix_sync', true, 'Habilita sincronização com Bitrix24', 100), ('enable_analytics', true, 'Habilita tracking de analytics', 100), ('enable_notifications', true, 'H …` | `supabase/migrations/20250103130000_seed_data.sql` |
| `system_settings` | `setting_key, setting_value, description, is_public` | `('company_name', '"Pink e Cerébro"', 'Nome da empresa', true), ('company_email', '"contato@pinkcerebro.com.br"', 'Email de contato', true), ('company_phone', '"+55 11 99999-9999"', 'Telefone de contato', true), ('max_quote_items', '50', 'Máximo de itens por orçamento', false), ('max_mockups_per_job', '20', 'Máximo de mockups por job', false), ('default_quote_validity_days', '30', 'Validade padrão …` | `supabase/migrations/20250103130000_seed_data.sql` |
| `notification_templates` | `code, name, subject, body_template, variables, is_active` | `( 'quote_approved', 'Orçamento Aprovado', 'Orçamento {{quote_number}} aprovado!', 'Parabéns! O cliente aprovou o orçamento {{quote_number}} no valor de {{total}}.', '["quote_number", "total", "client_name"]', true ), ( 'new_order', 'Novo Pedido', 'Novo pedido {{order_number}}', 'Um novo pedido {{order_number}} foi criado no valor de {{total}}.', '["order_number", "total", "client_name"]', true ), …` | `supabase/migrations/20250103130000_seed_data.sql` |
| `categories` | `name, slug, description, display_order, is_active` | `('Canecas', 'canecas', 'Canecas personalizadas de diversos materiais', 1, true), ('Camisetas', 'camisetas', 'Camisetas e vestuário personalizado', 2, true), ('Bonés', 'bones', 'Bonés e chapéus personalizados', 3, true), ('Squeezes', 'squeezes', 'Garrafas e squeezes personalizados', 4, true), ('Pen Drives', 'pen-drives', 'Pen drives e dispositivos USB personalizados', 5, true), ('Cadernos', 'cadern …` | `supabase/migrations/20250103140000_seed_no_gamification.sql` |
| `personalization_techniques` | `name, code, description, prompt_suffix, requires_color_count, base_cost_multiplier, is_active` | `( 'Bordado', 'embroidery', 'Técnica de bordado tradicional com fios coloridos', 'com bordado de alta qualidade, mostrando os detalhes das linhas e textura do bordado', true, 1.5, true ), ( 'Silk Screen', 'silk', 'Serigrafia tradicional, ideal para grandes volumes', 'com serigrafia nítida e uniforme, mostrando a qualidade da impressão', true, 1.0, true ), ( 'DTF (Direct to Film)', 'dtf', 'Impressão …` | `supabase/migrations/20250103140000_seed_no_gamification.sql` |
| `feature_flags` | `flag_name, is_enabled, description, rollout_percentage` | `('enable_ai_mockups', true, 'Habilita geração de mockups com IA', 100), ('enable_public_approval', true, 'Habilita aprovação pública de orçamentos', 100), ('enable_bitrix_sync', true, 'Habilita sincronização com Bitrix24', 100), ('enable_analytics', true, 'Habilita tracking de analytics', 100), ('enable_notifications', true, 'Habilita sistema de notificações', 100), ('enable_favorites', true, 'Hab …` | `supabase/migrations/20250103140000_seed_no_gamification.sql` |
| `system_settings` | `setting_key, setting_value, description, is_public` | `('company_name', '"Pink e Cerébro"', 'Nome da empresa', true), ('company_email', '"contato@pinkcerebro.com.br"', 'Email de contato', true), ('company_phone', '"+55 11 99999-9999"', 'Telefone de contato', true), ('max_quote_items', '50', 'Máximo de itens por orçamento', false), ('max_mockups_per_job', '20', 'Máximo de mockups por job', false), ('default_quote_validity_days', '30', 'Validade padrão …` | `supabase/migrations/20250103140000_seed_no_gamification.sql` |
| `notification_templates` | `code, name, subject, body_template, variables, is_active` | `( 'quote_approved', 'Orçamento Aprovado', 'Orçamento {{quote_number}} aprovado!', 'Parabéns! O cliente aprovou o orçamento {{quote_number}} no valor de {{total}}.', '["quote_number", "total", "client_name"]', true ), ( 'new_order', 'Novo Pedido', 'Novo pedido {{order_number}}', 'Um novo pedido {{order_number}} foi criado no valor de {{total}}.', '["order_number", "total", "client_name"]', true ), …` | `supabase/migrations/20250103140000_seed_no_gamification.sql` |
| `categories` | `name, slug, description, display_order, is_active` | `('Canecas', 'canecas', 'Canecas personalizadas de diversos materiais', 1, true), ('Camisetas', 'camisetas', 'Camisetas e vestuário personalizado', 2, true), ('Bonés', 'bones', 'Bonés e chapéus personalizados', 3, true), ('Squeezes', 'squeezes', 'Garrafas e squeezes personalizados', 4, true), ('Pen Drives', 'pen-drives', 'Pen drives e dispositivos USB personalizados', 5, true), ('Cadernos', 'cadern …` | `supabase/migrations/20250103150000_seed_updated.sql` |
| `personalization_techniques` | `name, code, description, prompt_suffix, requires_color_count, base_cost_multiplier, is_active` | `( 'Bordado', 'embroidery', 'Técnica de bordado tradicional com fios coloridos', 'com bordado de alta qualidade, mostrando os detalhes das linhas e textura do bordado', true, 1.5, true ), ( 'Silk Screen', 'silk', 'Serigrafia tradicional, ideal para grandes volumes', 'com serigrafia nítida e uniforme, mostrando a qualidade da impressão', true, 1.0, true ), ( 'DTF (Direct to Film)', 'dtf', 'Impressão …` | `supabase/migrations/20250103150000_seed_updated.sql` |
| `feature_flags` | `flag_name, is_enabled, description, rollout_percentage` | `('enable_ai_mockups', true, 'Habilita geração de mockups com IA', 100), ('enable_public_approval', true, 'Habilita aprovação pública de orçamentos', 100), ('enable_bitrix_sync', true, 'Habilita sincronização com Bitrix24', 100), ('enable_analytics', true, 'Habilita tracking de analytics', 100), ('enable_notifications', true, 'Habilita sistema de notificações', 100), ('enable_favorites', true, 'Hab …` | `supabase/migrations/20250103150000_seed_updated.sql` |
| `system_settings` | `setting_key, setting_value, description, is_public` | `('company_name', '"Pink e Cerébro"', 'Nome da empresa', true), ('company_email', '"contato@pinkcerebro.com.br"', 'Email de contato', true), ('company_phone', '"+55 11 99999-9999"', 'Telefone de contato', true), ('max_quote_items', '50', 'Máximo de itens por orçamento', false), ('max_mockups_per_job', '20', 'Máximo de mockups por job', false), ('default_quote_validity_days', '30', 'Validade padrão …` | `supabase/migrations/20250103150000_seed_updated.sql` |
| `notification_templates` | `code, name, subject, body_template, variables, is_active` | `( 'quote_approved', 'Orçamento Aprovado', 'Orçamento {{quote_number}} aprovado!', 'Parabéns! O cliente aprovou o orçamento {{quote_number}} no valor de {{total}}.', '["quote_number", "total", "client_name"]', true ), ( 'new_order', 'Novo Pedido', 'Novo pedido {{order_number}}', 'Um novo pedido {{order_number}} foi criado no valor de {{total}}.', '["order_number", "total", "client_name"]', true ), …` | `supabase/migrations/20250103150000_seed_updated.sql` |
| `supplier_field_mappings` | `supplier_id, source_field, source_path, target_table, target_field, transform_type, transform_config, is_active, priority, created_at, updated_at` | `('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0', '_ref', NULL, 'product_variants', 'sku', 'direct', NULL, true, 10, now(), now()), ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0', 'Sku', NULL, 'product_variants', 'supplier_sku', 'direct', NULL, true, 10, now(), now()), ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0', 'ColorCode', NULL, 'product_variants', 'color_code', 'direct', NULL, true, 10, now(), now()), ('bcfc0d02- …` | `supabase/migrations/20260610120200_silver_depara_03_seed_variant_mappings.sql` |
| `orders` | `seller_id, organization_id, client_name, client_company, subtotal, discount_amount, shipping_cost, total, status, fulfillment_status, payment_status, payment_method, created_at, updated_at` | `( '75921d8b-611f-4413-9ce5-afccdb733d26', '5db5aee1-064b-4ef4-9193-345dcd8274ea', 'Maria Fernanda Costa', 'TechCorp Brasil LTDA', 11500.00, 500.00, 350.00, 11350.00, 'confirmed', 'processing', 'pending', 'boleto', now() - INTERVAL '5 days', now() - INTERVAL '5 days' ), ( '75921d8b-611f-4413-9ce5-afccdb733d26', '5db5aee1-064b-4ef4-9193-345dcd8274ea', 'Carlos Mendes', 'Grupo Alfa Comercial', 4200.00 …` | `supabase/migrations/20260612125828_fix_orders_trigger_and_seed_corrected.sql` |
| `order_items` | `order_id, product_id, product_sku, product_name, product_image_url, quantity, unit_price, subtotal, discount_amount, personalization_cost, created_at` | `('11308c8e-fc34-400a-8217-5b85cd57c0f7', 'e0ad65da-6812-404e-bf7e-debf68774d6c', '18904', 'Garrafa térmica inox 320ml', 'https://imagedelivery.net/vKMs9Ow8bA_enuhLXZ2HAw/xbz-18904-01/public', 50, 45.00, 2250.00, 0, 0, now()), ('11308c8e-fc34-400a-8217-5b85cd57c0f7', '818883b9-11ca-4408-8f97-d472b5e299fe', 'KT-9094Q', 'Kit para café - 5 pçs', 'https://imagedelivery.net/vKMs9Ow8bA_enuhLXZ2HAw/sm-kt- …` | `supabase/migrations/20260612130502_seed_order_items_correct_subtotals.sql` |
| `product_badge_definitions` | `badge_key,name,short_label,description,business_rule,category,source_kind,data_source,placements,surfaces,icon_lucide,icon_emoji,color_token,class_bg,class_text,class_border,priority,sort_order,config,supports_expiration,is_enabled` | `('stockout','Fora de estoque','Esgotado','Produto sem saldo disponível em estoque.','products.is_stockout = TRUE (equivale a stock_quantity menor ou igual a 0).','status_estoque','computed','products.is_stockout',ARRAY['card_header_right'],ARRAY['catalog','super_filter','product_detail','comparison'],'PackageX','❌','red',NULL,NULL,NULL,99,10,'{}'::jsonb,false,true), ('low_stock','Estoque baixo','B …` | `supabase/migrations/20260627140133_seed_product_badge_definitions_pbd_v1.sql` |
| `shipping_boxes` | `id, code, name, outer_height_cm, outer_width_cm, outer_length_cm, wall_thickness_mm, empty_weight_g, max_weight_g, fill_factor, is_active, sort_order` | `('1a43b67a-2bea-856c-aae0-268d914f9d21', 'P', 'Caixa P', 27.00, 33.00, 33.00, 3, 0, 10000, 0.90, true, 1), ('184c412a-392e-8bc9-bccd-3852f0ecd0d1', 'M', 'Caixa M', 33.00, 33.00, 47.00, 3, 0, 20000, 0.90, true, 2), ('3f990d5d-b2aa-8c2c-a1d1-e76c6c089525', 'G', 'Caixa G', 36.00, 36.00, 54.00, 3, 0, 25000, 0.90, true, 3), ('3d412436-292c-89af-a179-5b9433cc75e8', 'GG', 'Caixa GG', 40.00, 50.00, 60.00, …` | `supabase/migrations/20261120030100_seed_shipping_boxes.sql` |
| `security_settings` | `setting_key, setting_value, description` | `( 'geo_blocking', jsonb_build_object('enabled', false, 'mode', 'whitelist'), 'Bloqueio geografico por pais (whitelist). Lido/escrito por src/hooks/admin/useGeoBlocking.ts.' ) ON CONFLICT (setting_key) DO NOTHING` | `supabase/migrations/20261202161500_seed_security_settings_geo_blocking.sql` |

## Auditoria de consistência (código × schema) — trate como NÃO VERIFICADO

> `status`: inclui estados só de UI/realtime (ex.: `uploading`, `SUBSCRIBED`) que nunca vão ao banco — confira o arquivo antes de concluir que falta valor no enum.

| Tipo | Problema | Onde |
|---|---|---|
| status | valor `not_ready` para `status` usado no código não existe em nenhum enum do banco/TS | `escreve:api/ready.ts` |
| status | valor `ready` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/kit-library/KitLibraryStats.tsx`<br>`compara:src/lib/kit-builder/persistence.ts`<br>`compara:src/pages/kit-builder/KitLibraryPage.tsx`<br>`escreve:api/ready.ts` |
| status | valor `method_not_allowed` para `status` usado no código não existe em nenhum enum do banco/TS | `escreve:api/revista-abrir.ts` |
| status | valor `not_configured` para `status` usado no código não existe em nenhum enum do banco/TS | `escreve:api/revista-abrir.ts` |
| status | valor `upstream_error` para `status` usado no código não existe em nenhum enum do banco/TS | `escreve:api/revista-abrir.ts` |
| status | valor `string` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:api/revista-abrir.ts`<br>`compara:src/hooks/quotes/useQuotePublicPortal.ts`<br>`compara:src/lib/ops/capacity-forecast.ts`<br>`compara:src/lib/products/stock-status.ts` |
| status | valor `fulfilled` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/admin/connections/CredentialsChangedBanner.tsx`<br>`compara:src/components/admin/connections/GlobalRefreshFromDbButton.tsx`<br>`compara:src/hooks/mockup/mockupGenerationService.ts`<br>`compara:src/hooks/mockup/mockupGeneratorModel.ts` |
| status | valor `step_up_error` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/admin/connections/IssueMcpKeyForm.tsx`<br>`compara:src/components/admin/security/keys/RotateMcpKeyDialog.tsx`<br>`compara:src/components/admin/security/keys/UpdateMcpKeyDialog.tsx`<br>`compara:src/pages/admin/DevChallengeExamplesPage.tsx` |
| status | valor `APROVADO` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/admin/products/video-gallery/videoValidation.ts` |
| status | valor `APROVADO_COM_RESSALVAS` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/admin/products/video-gallery/videoValidation.ts` |
| status | valor `REPROVADO` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/admin/products/video-gallery/videoValidation.ts` |
| status | valor `Status` para `status` usado no código não existe em nenhum enum do banco/TS | `escreve:src/components/audit/AuditHistory.tsx` |
| status | valor `PASSED` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/audit/AuditReport.tsx` |
| status | valor `aligned` para `status` usado no código não existe em nenhum enum do banco/TS | `escreve:src/components/bi/ClientCategoryRadar.tsx` |
| status | valor `client-only` para `status` usado no código não existe em nenhum enum do banco/TS | `escreve:src/components/bi/ClientCategoryRadar.tsx` |
| status | valor `gap` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/bi/ClientCategoryRadar.tsx`<br>`escreve:src/components/bi/ClientCategoryRadar.tsx` |
| status | valor `super` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/bi/ClientCategoryRadar.tsx` |
| status | valor `underindex` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/bi/ClientCategoryRadar.tsx` |
| status | valor `order` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/dashboard/MyClientsWidget.tsx` |
| status | valor `SUBSCRIBED` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/dashboard/MyDiscountRequestsWidget.tsx` |
| status | valor `CHANNEL_ERROR` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/dashboard/MyDiscountRequestsWidget.tsx`<br>`compara:src/hooks/kit-builder/useCustomKitsRealtime.ts`<br>`compara:src/hooks/kit-builder/useKitCollaboration.ts`<br>`compara:src/hooks/quotes/useQuotes.ts` |
| status | valor `CLOSED` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/dashboard/MyDiscountRequestsWidget.tsx` |
| status | valor `TIMED_OUT` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/dashboard/MyDiscountRequestsWidget.tsx`<br>`compara:src/hooks/kit-builder/useCustomKitsRealtime.ts`<br>`compara:src/hooks/kit-builder/useKitCollaboration.ts`<br>`compara:src/hooks/quotes/useQuotes.ts` |
| status | valor `overstocked` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/inventory/StockDashboard.tsx`<br>`compara:src/hooks/products/useVariantStock.ts`<br>`compara:src/types/stock.ts` |
| status | valor `Concluído` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/kit-builder/PersonalizationConfig.tsx` |
| status | valor `Inválido` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/kit-builder/PersonalizationConfig.tsx` |
| status | valor `dimension` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/pricing/calculator/QuantityComparisonTable.tsx`<br>`escreve:src/components/pricing/calculator/QuantityComparisonTable.tsx` |
| status | valor `to_confirm` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/products/InlinePriceCalculator.tsx`<br>`escreve:src/lib/pricing/supplierCostTier.ts` |
| status | valor `verified` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/security/MfaChallengeDialog.tsx`<br>`compara:src/services/authService.ts`<br>`escreve:src/components/security/MfaEnrollmentDialog.tsx` |
| status | valor `CRITICAL` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/system/PipelineHealthHistoryCard.tsx`<br>`compara:src/lib/system/pipeline-observability.ts` |
| status | valor `succeeded` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/workflows/WorkflowCanvas.tsx` |
| status | valor `incomplete` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/hooks/freight/useKitFreightPlan.ts`<br>`compara:src/lib/freight/fromKit.ts`<br>`compara:src/lib/freight/planFreight.ts`<br>`compara:src/lib/freight/readiness.ts` |
| status | valor `violations` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/pages/kit-builder/useKitBuilderQuote.ts`<br>`escreve:src/hooks/kit-builder/useKitFitsValidation.ts`<br>`escreve:src/hooks/kit-builder/useKitMinQuantityValidation.ts` |
| status | valor `changed` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/lib/kit-builder/revalidation-messages.ts`<br>`compara:src/pages/kit-builder/useKitBuilderQuote.ts`<br>`escreve:src/hooks/kit-builder/useKitPriceValidation.ts` |
| status | valor `volumes_demais` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/lib/freight/planFreight.ts`<br>`escreve:src/lib/freight/packSingleProduct.ts` |
| status | valor `found` para `status` usado no código não existe em nenhum enum do banco/TS | `escreve:src/lib/pricing/supplierCostTier.ts` |
| status | valor `WARNING` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/lib/system/pipeline-observability.ts` |
| status | valor `confirming` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/pages/auth/SSOCallbackPage.tsx` |
| status | valor `queued` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:supabase/functions/_shared/ci-vitality.ts` |
| status | valor `already_applied` para `status` usado no código não existe em nenhum enum do banco/TS | `escreve:supabase/functions/crm-callback-reprocess/index.ts` |
| status | valor `reprocessed` para `status` usado no código não existe em nenhum enum do banco/TS | `escreve:supabase/functions/crm-callback-reprocess/index.ts` |
| status | valor `desligado` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:supabase/functions/dp-colaboradores-bridge/index.ts` |
| status | valor `pass` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:supabase/functions/full-op-diagnostics/index.ts`<br>`escreve:supabase/functions/full-op-diagnostics/index.ts` |
| status | valor `unhealthy` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:supabase/functions/health-check/index.ts`<br>`escreve:supabase/functions/health-check/index.ts` |
| status | valor `duplicate_ignored` para `status` usado no código não existe em nenhum enum do banco/TS | `escreve:supabase/functions/receive-crm-callback/index.ts` |
| status | valor `skipped_claim_error` para `status` usado no código não existe em nenhum enum do banco/TS | `escreve:supabase/functions/webhook-dispatcher/index.ts` |
| status | valor `skipped_duplicate` para `status` usado no código não existe em nenhum enum do banco/TS | `escreve:supabase/functions/webhook-dispatcher/index.ts` |
| status | valor `request` para `step` usado no código não existe em nenhum enum do banco/TS | `compara:supabase/functions/step-up-verify/index.ts`<br>`escreve:recovery/src-legacy/src/hooks/useStepUpAuth.ts`<br>`escreve:src/hooks/auth/useStepUpAuth.ts`<br>`escreve:supabase/functions/step-up-verify/index.ts` |
| status | valor `verify_password` para `step` usado no código não existe em nenhum enum do banco/TS | `compara:supabase/functions/step-up-verify/index.ts`<br>`escreve:recovery/src-legacy/src/hooks/useStepUpAuth.ts`<br>`escreve:src/hooks/auth/useStepUpAuth.ts`<br>`escreve:supabase/functions/step-up-verify/index.ts` |
| status | valor `verify_otp` para `step` usado no código não existe em nenhum enum do banco/TS | `compara:supabase/functions/step-up-verify/index.ts`<br>`escreve:recovery/src-legacy/src/hooks/useStepUpAuth.ts`<br>`escreve:src/hooks/auth/useStepUpAuth.ts`<br>`escreve:supabase/functions/step-up-verify/index.ts` |
| status | valor `cancel` para `step` usado no código não existe em nenhum enum do banco/TS | `compara:supabase/functions/step-up-verify/index.ts`<br>`escreve:recovery/src-legacy/src/hooks/useStepUpAuth.ts`<br>`escreve:src/hooks/auth/useStepUpAuth.ts` |
| status | valor `password` para `step` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/auth/StepUpAuthDialog.tsx` |
| status | valor `otp` para `step` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/auth/StepUpAuthDialog.tsx` |
| status | valor `intro` para `step` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/security/MfaEnrollmentDialog.tsx` |
| status | valor `qr` para `step` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/security/MfaEnrollmentDialog.tsx` |
| status | valor `verify` para `step` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/security/MfaEnrollmentDialog.tsx` |
| status | valor `specs` para `step` usado no código não existe em nenhum enum do banco/TS | `compara:src/types/domain/simulator-wizard.ts`<br>`escreve:src/types/domain/simulator-wizard.ts` |
| status | valor `Criados` para `stage` usado no código não existe em nenhum enum do banco/TS | `escreve:recovery/src-legacy/src/pages/quotes-dashboard/useQuotesDashboard.ts` |
| status | valor `Enviados` para `stage` usado no código não existe em nenhum enum do banco/TS | `escreve:recovery/src-legacy/src/pages/quotes-dashboard/useQuotesDashboard.ts` |
| status | valor `Respondidos` para `stage` usado no código não existe em nenhum enum do banco/TS | `escreve:recovery/src-legacy/src/pages/quotes-dashboard/useQuotesDashboard.ts` |
| status | valor `Aprovados` para `stage` usado no código não existe em nenhum enum do banco/TS | `escreve:recovery/src-legacy/src/pages/quotes-dashboard/useQuotesDashboard.ts` |
| status | valor `generating` para `stage` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/quotes/PdfGenerationDialog.tsx` |
| status | valor `ready` para `stage` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/quotes/PdfGenerationDialog.tsx` |
| status | valor `CLOSED` para `state` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/admin/telemetry/BreakerStatusCard.tsx` |
| status | valor `OPEN` para `state` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/admin/telemetry/BreakerStatusCard.tsx`<br>`compara:supabase/functions/_shared/circuit-breaker.ts` |
| status | valor `HALF_OPEN` para `state` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/admin/telemetry/BreakerStatusCard.tsx`<br>`compara:supabase/functions/_shared/circuit-breaker.ts` |
| status | valor `in-window` para `state` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/intelligence/GoldSyncBadge.tsx` |
| status | valor `alert` para `state` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/kit-builder/kit-summary/KitValidationChecklist.tsx`<br>`escreve:src/components/kit-builder/kit-summary/KitValidationChecklist.tsx` |
| status | valor `collapsed` para `state` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/ui/sidebar.tsx`<br>`escreve:src/components/ui/sidebar.tsx` |
| status | valor `object` para `state` usado no código não existe em nenhum enum do banco/TS | `compara:src/hooks/quotes/useQuoteBuilderState.ts` |
| status | valor `closed` para `state` usado no código não existe em nenhum enum do banco/TS | `compara:src/hooks/voice/feedbackSounds.ts` |
| status | valor `suspended` para `state` usado no código não existe em nenhum enum do banco/TS | `compara:src/hooks/voice/feedbackSounds.ts` |
| status | valor `installed` para `state` usado no código não existe em nenhum enum do banco/TS | `compara:src/lib/sw-register.ts` |
| status | valor `selected` para `state` usado no código não existe em nenhum enum do banco/TS | `compara:src/pages/__visual/DatePickerFieldHarness.tsx` |
| status | valor `in_flight` para `state` usado no código não existe em nenhum enum do banco/TS | `compara:supabase/functions/generate-ad-image/idempotency.ts`<br>`escreve:supabase/functions/generate-ad-image/idempotency.ts` |
| status | valor `verified` para `cf_sync_status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/admin/products/image-gallery/useProductImageGallery.ts`<br>`compara:src/pages/admin/AdminCloudflareImagesPage.tsx`<br>`filtra:supabase/functions/generate-blurhashes/index.ts`<br>`filtra:supabase/functions/hash-product-images/index.ts` |
| status | valor `orphaned` para `cf_sync_status` usado no código não existe em nenhum enum do banco/TS | `compara:src/pages/admin/AdminCloudflareImagesPage.tsx` |
| status | valor `string` para `enrichment_status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/admin/products/kit-components/api.ts` |
| status | valor `REPROVADO` para `validation_status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/admin/products/video-gallery/videoValidation.ts` |
| status | valor `ausente` para `estado` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/quotes/QuoteDraftRecovery.tsx`<br>`escreve:src/hooks/quotes/quoteDraftApply.ts` |
| status | valor `ilegivel` para `estado` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/quotes/QuoteDraftRecovery.tsx`<br>`escreve:src/hooks/quotes/quoteDraftApply.ts` |
| status | valor `string` para `seo_status` usado no código não existe em nenhum enum do banco/TS | `compara:src/hooks/admin/useSeoCatalog.ts` |
| status | valor `out_of_stock_with_restock` para `availability_status` usado no código não existe em nenhum enum do banco/TS | `filtra:src/hooks/stock/useRestockForecast.ts` |
| status | valor `ready` para `cloudflare_status` usado no código não existe em nenhum enum do banco/TS | `compara:src/lib/external-db/products-detail.ts` |
| status | valor `synced` para `sync_status` usado no código não existe em nenhum enum do banco/TS | `escreve:supabase/functions/product-webhook/index.ts` |
| coluna | coluna `avatar_path` usada no código não existe no schema de `profiles` |  |
| coluna | coluna `avatar_url` usada no código não existe no schema de `profiles` |  |
| coluna | coluna `count` usada no código não existe no schema de `profiles` |  |
| coluna | coluna `admin_notes` usada no código não existe no schema de `discount_approval_requests` |  |
| coluna | coluna `created_at` usada no código não existe no schema de `discount_approval_requests` |  |
| coluna | coluna `max_allowed_percent` usada no código não existe no schema de `discount_approval_requests` |  |
| coluna | coluna `responded_at` usada no código não existe no schema de `discount_approval_requests` |  |
| coluna | coluna `seller_id` usada no código não existe no schema de `discount_approval_requests` |  |
| coluna | coluna `artwork_urls` usada no código não existe no schema de `quote_items` |  |
| coluna | coluna `created_at` usada no código não existe no schema de `quote_items` |  |
| coluna | coluna `has_personalization` usada no código não existe no schema de `quote_items` |  |
| coluna | coluna `mockup_urls` usada no código não existe no schema de `quote_items` |  |
| coluna | coluna `personalization_config` usada no código não existe no schema de `quote_items` |  |
| coluna | coluna `product_description` usada no código não existe no schema de `quote_items` |  |
| coluna | coluna `product_variant_id` usada no código não existe no schema de `quote_items` |  |
| coluna | coluna `selected_packaging_id` usada no código não existe no schema de `quote_items` |  |
| coluna | coluna `selected_packaging_name` usada no código não existe no schema de `quote_items` |  |
| coluna | coluna `selected_packaging_unit_cost` usada no código não existe no schema de `quote_items` |  |
| coluna | coluna `updated_at` usada no código não existe no schema de `quote_items` |  |
| coluna | coluna `is_public` usada no código não existe no schema de `collections` |  |
| coluna | coluna `share_expires_at` usada no código não existe no schema de `collections` |  |
| coluna | coluna `share_token` usada no código não existe no schema de `collections` |  |
| coluna | coluna `tax_amount` usada no código não existe no schema de `orders` |  |
| coluna | coluna `total` usada no código não existe no schema de `orders` |  |
| coluna | coluna `personalization_cost` usada no código não existe no schema de `order_items` |  |
| coluna | coluna `subtotal` usada no código não existe no schema de `order_items` |  |
| coluna | coluna `approved_at` usada no código não existe no schema de `quotes` |  |
| coluna | coluna `bitrix_deal_id` usada no código não existe no schema de `quotes` |  |
| coluna | coluna `bitrix_quote_id` usada no código não existe no schema de `quotes` |  |
| coluna | coluna `client_response` usada no código não existe no schema de `quotes` |  |
| coluna | coluna `client_response_at` usada no código não existe no schema de `quotes` |  |
| coluna | coluna `client_response_notes` usada no código não existe no schema de `quotes` |  |
| coluna | coluna `created_at` usada no código não existe no schema de `quotes` |  |
| coluna | coluna `crm_deal_id` usada no código não existe no schema de `quotes` |  |
| coluna | coluna `crm_synced_at` usada no código não existe no schema de `quotes` |  |
| coluna | coluna `discount_approval_status` usada no código não existe no schema de `quotes` |  |
| coluna | coluna `discount_approved_at` usada no código não existe no schema de `quotes` |  |
| coluna | coluna `estimated_delivery_days` usada no código não existe no schema de `quotes` |  |
| coluna | coluna `freight_mix_mode` usada no código não existe no schema de `quotes` |  |
| coluna | coluna `freight_plan` usada no código não existe no schema de `quotes` |  |
| coluna | coluna `is_latest_version` usada no código não existe no schema de `quotes` |  |
| coluna | coluna `issuer_company_id` usada no código não existe no schema de `quotes` |  |
| coluna | coluna `parent_quote_id` usada no código não existe no schema de `quotes` |  |
| coluna | coluna `real_subtotal` usada no código não existe no schema de `quotes` |  |
| coluna | coluna `sent_at` usada no código não existe no schema de `quotes` |  |
| coluna | coluna `show_freight_plan_to_client` usada no código não existe no schema de `quotes` |  |
| coluna | coluna `synced_at` usada no código não existe no schema de `quotes` |  |
| coluna | coluna `synced_to_bitrix` usada no código não existe no schema de `quotes` |  |
| coluna | coluna `updated_at` usada no código não existe no schema de `quotes` |  |
| coluna | coluna `version` usada no código não existe no schema de `quotes` |  |
| coluna | coluna `filter_states` usada no código não existe no schema de `user_preferences` |  |
| coluna | coluna `env_key` usada no código não existe no schema de `external_connections` |  |
| coluna | coluna `is_pinned` usada no código não existe no schema de `custom_kits` |  |
| coluna | coluna `aspect_ratio` usada no código não existe no schema de `magic_up_generations` |  |
| coluna | coluna `channel` usada no código não existe no schema de `magic_up_generations` |  |
| coluna | coluna `copy_pack` usada no código não existe no schema de `magic_up_generations` |  |
| coluna | coluna `metadata` usada no código não existe no schema de `magic_up_generations` |  |
| coluna | coluna `quality_score` usada no código não existe no schema de `magic_up_generations` |  |
| coluna | coluna `status` usada no código não existe no schema de `magic_up_generations` |  |
| coluna | coluna `ai_description` usada no código não existe no schema de `products` |  |
| coluna | coluna `ai_generated_at` usada no código não existe no schema de `products` |  |
| coluna | coluna `ai_summary` usada no código não existe no schema de `products` |  |
| coluna | coluna `ai_title` usada no código não existe no schema de `products` |  |
| coluna | coluna `ai_version` usada no código não existe no schema de `products` |  |
| coluna | coluna `brand` usada no código não existe no schema de `products` |  |
| coluna | coluna `category_id` usada no código não existe no schema de `products` |  |
| coluna | coluna `category_name` usada no código não existe no schema de `products` |  |
| coluna | coluna `certificates` usada no código não existe no schema de `products` |  |
| coluna | coluna `cost_price` usada no código não existe no schema de `products` |  |
| coluna | coluna `deleted_at` usada no código não existe no schema de `products` |  |
| coluna | coluna `description` usada no código não existe no schema de `products` |  |
| coluna | coluna `images` usada no código não existe no schema de `products` |  |
| coluna | coluna `is_closeout` usada no código não existe no schema de `products` |  |
| coluna | coluna `lead_time_days` usada no código não existe no schema de `products` |  |
| coluna | coluna `locked_fields` usada no código não existe no schema de `products` |  |
| coluna | coluna `min_quantity` usada no código não existe no schema de `products` |  |
| coluna | coluna `modo_de_uso` usada no código não existe no schema de `products` |  |
| coluna | coluna `name` usada no código não existe no schema de `products` |  |
| coluna | coluna `ncm_code` usada no código não existe no schema de `products` |  |
| coluna | coluna `nome` usada no código não existe no schema de `products` |  |
| coluna | coluna `primary_image_url` usada no código não existe no schema de `products` |  |
| coluna | coluna `related_references` usada no código não existe no schema de `products` |  |
| coluna | coluna `sale_price` usada no código não existe no schema de `products` |  |
| coluna | coluna `ships_separately` usada no código não existe no schema de `products` |  |
| coluna | coluna `sku` usada no código não existe no schema de `products` |  |
| coluna | coluna `sku_promo` usada no código não existe no schema de `products` |  |
| coluna | coluna `stock_quantity` usada no código não existe no schema de `products` |  |
| coluna | coluna `supplier_id` usada no código não existe no schema de `products` |  |
| coluna | coluna `supplier_reference` usada no código não existe no schema de `products` |  |
| coluna | coluna `tags` usada no código não existe no schema de `products` |  |
| coluna | coluna `view_count` usada no código não existe no schema de `products` |  |
| coluna | coluna `warranty_months` usada no código não existe no schema de `products` |  |
| coluna | coluna `created_at` usada no código não existe no schema de `quote_item_personalizations` |  |
| coluna | coluna `updated_at` usada no código não existe no schema de `quote_item_personalizations` |  |
| coluna | coluna `permission_id` usada no código não existe no schema de `role_permissions` |  |
| coluna | coluna `approval_required_above` usada no código não existe no schema de `seller_discount_limits` |  |
| coluna | coluna `approval_required_above_amount` usada no código não existe no schema de `seller_discount_limits` |  |
| coluna | coluna `id` usada no código não existe no schema de `seller_discount_limits` |  |
| coluna | coluna `notes` usada no código não existe no schema de `seller_discount_limits` |  |
| coluna | coluna `component_name` usada no código não existe no schema de `product_kit_components` |  |
| coluna | coluna `component_type_code` usada no código não existe no schema de `product_kit_components` |  |
| coluna | coluna `enrichment_status` usada no código não existe no schema de `product_kit_components` |  |
| coluna | coluna `dns_ms` usada no código não existe no schema de `connection_test_history` |  |
| coluna | coluna `download_ms` usada no código não existe no schema de `connection_test_history` |  |
| coluna | coluna `request_url` usada no código não existe no schema de `connection_test_history` |  |
| coluna | coluna `response_body` usada no código não existe no schema de `connection_test_history` |  |
| coluna | coluna `response_headers` usada no código não existe no schema de `connection_test_history` |  |
| coluna | coluna `tcp_ms` usada no código não existe no schema de `connection_test_history` |  |
| coluna | coluna `tls_ms` usada no código não existe no schema de `connection_test_history` |  |
| coluna | coluna `triggered_by_user_id` usada no código não existe no schema de `connection_test_history` |  |
| coluna | coluna `ttfb_ms` usada no código não existe no schema de `connection_test_history` |  |
| coluna | coluna `is_active` usada no código não existe no schema de `integration_credentials` |  |
| coluna | coluna `connection_id` usada no código não existe no schema de `external_connections_sync_log` |  |
| coluna | coluna `connection_name` usada no código não existe no schema de `external_connections_sync_log` |  |
| coluna | coluna `records_failed` usada no código não existe no schema de `external_connections_sync_log` |  |
| coluna | coluna `records_processed` usada no código não existe no schema de `external_connections_sync_log` |  |
| coluna | coluna `started_at` usada no código não existe no schema de `external_connections_sync_log` |  |
| coluna | coluna `sync_type` usada no código não existe no schema de `external_connections_sync_log` |  |
| coluna | coluna `created_at` usada no código não existe no schema de `inbound_webhook_events` |  |
| coluna | coluna `error_message` usada no código não existe no schema de `inbound_webhook_events` |  |
| coluna | coluna `ip_address` usada no código não existe no schema de `inbound_webhook_events` |  |
| coluna | coluna `name` usada no código não existe no schema de `inbound_webhook_endpoints` |  |
| coluna | coluna `auto_disabled_at` usada no código não existe no schema de `outbound_webhooks` |  |
| coluna | coluna `auto_disabled_reason` usada no código não existe no schema de `outbound_webhooks` |  |
| coluna | coluna `duration_ms` usada no código não existe no schema de `admin_audit_log` |  |
| coluna | coluna `finished_at` usada no código não existe no schema de `admin_audit_log` |  |
| coluna | coluna `payload_summary` usada no código não existe no schema de `admin_audit_log` |  |
| coluna | coluna `source` usada no código não existe no schema de `admin_audit_log` |  |
| coluna | coluna `started_at` usada no código não existe no schema de `admin_audit_log` |  |
| coluna | coluna `status` usada no código não existe no schema de `admin_audit_log` |  |
| coluna | coluna `change_type` usada no código não existe no schema de `price_history` |  |
| coluna | coluna `changed_at` usada no código não existe no schema de `price_history` |  |
| coluna | coluna `new_values` usada no código não existe no schema de `price_history` |  |
| coluna | coluna `category` usada no código não existe no schema de `saved_filters` |  |
| coluna | coluna `is_active` usada no código não existe no schema de `mockup_templates` |  |
| coluna | coluna `is_featured` usada no código não existe no schema de `mockup_templates` |  |
| coluna | coluna `active` usada no código não existe no schema de `suppliers` |  |
| coluna | coluna `received_at` usada no código não existe no schema de `crm_callback_events` |  |
| coluna | coluna `status` usada no código não existe no schema de `xbz_gallery_staging` |  |
| coluna | coluna `default_lead_time_days` usada no código não existe no schema de `supplier_settings` |  |
| coluna | coluna `supplier_id` usada no código não existe no schema de `supplier_settings` |  |
| coluna | coluna `id` usada no código não existe no schema de `variant_supplier_sources` |  |
| coluna | coluna `is_active` usada no código não existe no schema de `variant_supplier_sources` |  |
| coluna | coluna `is_preferred` usada no código não existe no schema de `variant_supplier_sources` |  |
| coluna | coluna `last_synced_at` usada no código não existe no schema de `variant_supplier_sources` |  |
| coluna | coluna `quantity` usada no código não existe no schema de `variant_supplier_sources` |  |
| coluna | coluna `sale_multiplier` usada no código não existe no schema de `variant_supplier_sources` |  |
| coluna | coluna `variant_id` usada no código não existe no schema de `variant_supplier_sources` |  |
| coluna | coluna `color_code` usada no código não existe no schema de `product_variants` |  |
| coluna | coluna `color_hex` usada no código não existe no schema de `product_variants` |  |
| coluna | coluna `color_name` usada no código não existe no schema de `product_variants` |  |
| coluna | coluna `selected_thumbnail` usada no código não existe no schema de `product_variants` |  |
| coluna | coluna `size_code` usada no código não existe no schema de `product_variants` |  |
| coluna | coluna `area_maxima_texto` usada no código não existe no schema de `tabela_preco_gravacao_oficial` |  |
| coluna | coluna `ativo` usada no código não existe no schema de `tabela_preco_gravacao_oficial` |  |
| coluna | coluna `cobra_por_cor` usada no código não existe no schema de `tabela_preco_gravacao_oficial` |  |
| coluna | coluna `codigo_tabela` usada no código não existe no schema de `tabela_preco_gravacao_oficial` |  |
| coluna | coluna `id` usada no código não existe no schema de `tabela_preco_gravacao_oficial` |  |
| coluna | coluna `max_cores` usada no código não existe no schema de `tabela_preco_gravacao_oficial` |  |
| coluna | coluna `cidade` usada no código não existe no schema de `companies` |  |
| coluna | coluna `cnpj` usada no código não existe no schema de `companies` |  |
| coluna | coluna `estado` usada no código não existe no schema de `companies` |  |
| coluna | coluna `instagram` usada no código não existe no schema de `companies` |  |
| coluna | coluna `is_customer` usada no código não existe no schema de `companies` |  |
| coluna | coluna `is_supplier` usada no código não existe no schema de `companies` |  |
| coluna | coluna `logo_url` usada no código não existe no schema de `companies` |  |
| coluna | coluna `nome_fantasia` usada no código não existe no schema de `companies` |  |
| coluna | coluna `ramo_atividade` usada no código não existe no schema de `companies` |  |
| coluna | coluna `razao_social` usada no código não existe no schema de `companies` |  |
| coluna | coluna `title` usada no código não existe no schema de `companies` |  |
| coluna | coluna `website` usada no código não existe no schema de `companies` |  |
| coluna | coluna `cache_hit` usada no código não existe no schema de `query_telemetry` |  |
| coluna | coluna `deleted_at` usada no código não existe no schema de `product_images` |  |
| coluna | coluna `format` usada no código não existe no schema de `product_images` |  |
| coluna | coluna `id` usada no código não existe no schema de `product_images` |  |
| coluna | coluna `is_active` usada no código não existe no schema de `product_images` |  |
| coluna | coluna `product_id` usada no código não existe no schema de `product_images` |  |
| coluna | coluna `url_cdn` usada no código não existe no schema de `product_images` |  |
| coluna | coluna `width_px` usada no código não existe no schema de `product_images` |  |
| coluna | coluna `is_active` usada no código não existe no schema de `users` |  |
| coluna | coluna `is_vendedor` usada no código não existe no schema de `users` |  |
| coluna | coluna `body_template` usada no código não existe no schema de `notification_templates` |  |
| coluna | coluna `code` usada no código não existe no schema de `notification_templates` |  |
| coluna | coluna `is_active` usada no código não existe no schema de `notification_templates` |  |
| coluna | coluna `subject` usada no código não existe no schema de `notification_templates` |  |
| tabela | tabela `...` usada no código não existe nas migrations/types do repo | `src/lib/supabase-untyped.ts`<br>`supabase/migrations/20260621235500_faxina_restore_18_frontend_referenced_tables_APLICADO.sql` |
| tabela | tabela `a` usada no código não existe nas migrations/types do repo | `scripts/ai-context/cenarios.mjs`<br>`scripts/check-select-columns.mjs` |
| tabela | tabela `ai_workflow_runs` usada no código não existe nas migrations/types do repo | `src/hooks/admin/useWorkflows.ts`<br>`supabase/functions/run-workflow/index.ts` |
| tabela | tabela `ai_workflows` usada no código não existe nas migrations/types do repo | `src/hooks/admin/useWorkflows.ts`<br>`supabase/functions/run-workflow/index.ts` |
| tabela | tabela `b` usada no código não existe nas migrations/types do repo | `scripts/check-select-columns.mjs` |
| tabela | tabela `ci_vitality_alerts` usada no código não existe nas migrations/types do repo | `supabase/functions/ci-vitality-monitor/index.ts` |
| tabela | tabela `ci_vitality_snapshots` usada no código não existe nas migrations/types do repo | `supabase/functions/ci-vitality-monitor/index.ts` |
| tabela | tabela `clients` usada no código não existe nas migrations/types do repo | `tests/scripts/check-cnpj-render.test.mjs` |
| tabela | tabela `consent_logs` usada no código não existe nas migrations/types do repo | `src/lib/legal/consent.ts`<br>`src/services/consentService.ts`<br>`supabase/functions/anonymize-user/index.ts` |
| tabela | tabela `contacts` usada no código não existe nas migrations/types do repo | `scripts/ai-context/gerar.unit.mjs`<br>`supabase/functions/expert-chat/index.ts` |
| tabela | tabela `crm_deal_items` usada no código não existe nas migrations/types do repo | `src/hooks/crm/useCrmDeals.ts` |
| tabela | tabela `crm_deals` usada no código não existe nas migrations/types do repo | `src/hooks/crm/useCrmDeals.ts` |
| tabela | tabela `crm_seller_identity_links` usada no código não existe nas migrations/types do repo | `supabase/functions/crm-db-bridge/index.ts`<br>`tests/security/crm-db-bridge-seller-scope.test.ts` |
| tabela | tabela `customers` usada no código não existe nas migrations/types do repo | `supabase/functions/expert-chat/index.ts` |
| tabela | tabela `customization_price_tables` usada no código não existe nas migrations/types do repo | `tests/scripts/check-supabase-reference-catalog.test.mjs` |
| tabela | tabela `dashboard_table` usada no código não existe nas migrations/types do repo | `scripts/ai-context/gerar.unit.mjs` |
| tabela | tabela `emails` usada no código não existe nas migrations/types do repo | `scripts/ai-context/gerar.unit.mjs` |
| tabela | tabela `endomarketing_themes` usada no código não existe nas migrations/types do repo | `src/components/admin/products/productMarketingData.ts` |
| tabela | tabela `fantasma` usada no código não existe nas migrations/types do repo | `scripts/ai-context/cenarios.mjs` |
| tabela | tabela `fixture_table` usada no código não existe nas migrations/types do repo | `scripts/ai-context/gerar.unit.mjs` |
| tabela | tabela `foreign_quotes` usada no código não existe nas migrations/types do repo | `tests/scripts/check-supabase-reference-catalog.test.mjs` |
| tabela | tabela `ghost_table` usada no código não existe nas migrations/types do repo | `scripts/ai-context/gerar.unit.mjs` |
| tabela | tabela `issuer_companies` usada no código não existe nas migrations/types do repo | `src/hooks/quotes/useQuoteIssuerCompany.ts` |
| tabela | tabela `literal` usada no código não existe nas migrations/types do repo | `scripts/check-select-columns.mjs` |
| tabela | tabela `magazine_recipient_links` usada no código não existe nas migrations/types do repo | `src/services/magazineRecipientService.ts` |
| tabela | tabela `magazine_recipient_open_network` usada no código não existe nas migrations/types do repo | `src/services/magazineRecipientService.ts` |
| tabela | tabela `magazine_recipient_opens` usada no código não existe nas migrations/types do repo | `src/services/magazineRecipientService.ts` |
| tabela | tabela `messages` usada no código não existe nas migrations/types do repo | `recovery/RealtimeMessagesExample.tsx` |
| tabela | tabela `payments` usada no código não existe nas migrations/types do repo | `scripts/ai-context/gerar.unit.mjs` |
| tabela | tabela `pg_class` usada no código não existe nas migrations/types do repo | `tests/security/rls-validation.test.ts` |
| … +262 linhas — lista completa em `context.json` | | |

## Lacunas — o que este contexto NÃO consegue responder (perguntas para o dono do negócio)

- `optimization_queue.guardrail_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `quotes.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `archive.conversation_delivery_status.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `archive.magic_up_public_shares.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `archive.sm_worker_partitions.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `archive.system_changelog.step_number` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `cf_recon.action_log.old_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `cf_recon.action_log.new_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `access_blocked_log.state` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `ai_enrichment_queue.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `ai_usage_logs.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `asia_upload_mapping.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `city_whitelist.state` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `conversation_audit_logs.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `external_connections_sync_log.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `import_pipeline_steps.fase` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `import_pipeline_steps.etapa` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `import_pipeline_steps.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `magic_up_campaigns.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `mockup_generation_jobs.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `notifications.delivery_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `optimization_queue_runs.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `optimization_queue_runs.guardrail_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `orders.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `orders.fulfillment_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `pipeline_run_log.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `product_fiscal.tax_reference_state` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `product_supply.sync_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `product_sync_logs.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `product_videos.cloudflare_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `simulator_wizard_drafts.wizard_step` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `sm_site_url_map.search_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `quotes_inbound.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `webhook_inbound_log.http_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `magazines.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `admin_audit_log_y2025m12.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `admin_audit_log_y2026m01.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `admin_audit_log_y2026m02.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `admin_audit_log_y2026m03.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `admin_audit_log_y2026m04.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `admin_audit_log_y2026m05.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `admin_audit_log_y2026m06.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `conversation_delivery_status.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `custom_kits.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `discount_approval_requests.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `magic_up_public_shares.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `user_onboarding.current_step` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `webhook_delivery_metrics.http_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `webhook_delivery_metrics_y2026m05.http_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `webhook_delivery_metrics_y2026m06.http_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `auth.mfa_factors.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `cron.job_run_details.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `reward_redemptions.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `sync_jobs.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `bitrix_deals.stage` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `bitrix_sync_logs.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `company_addresses.estado` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `simulation_runs.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `quote_approval_tokens.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `kit_share_tokens.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `_deprecated_silver_images_queue_20260606.img_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `video_sim_results.queue_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `product_images.cf_sync_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `supplier_freshness_alert_log.situacao` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `acesso_usuario.situacao` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `tarefas.status_mudou_em` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- 159/558 tabelas sem `COMMENT ON TABLE` — o significado de negócio não está no schema: `archive.user_allowed_ips`, `_bkp_depara_somarcas_20261208`, `_bkp_depara_spot_subtipo_20261208`, `_bkp_depara_xbz_asia_spot_20261208`, `_bkp_f4a_pad_cat_20261209190000`, `_bkp_f4a_pca_20261209190000`, `_bkp_f4a_pca_criadas_20261209190000`, `_bkp_f4a_products_cat_20261209190000`, `_bkp_f4b_pad_tec_20261209200000`, `_bkp_f4b_pm_criadas_20261209200000`, `_bkp_f4b_prod_mat_20261209200000`, `_bkp_f4b_svm_20261209200000` …
- Há tabelas usadas no código sem migration no repo — o schema real pode ter sido alterado pelo painel.

## Regras manuais presentes

- `manual/regras.md`
