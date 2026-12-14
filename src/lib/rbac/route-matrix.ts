/**
 * SSOT auditável da matriz de acesso por rota.
 *
 * Esta tabela é a fonte única para a página /admin/rbac-rotas.
 * Atualize SEMPRE que adicionar/remover uma rota técnica ou trocar guard.
 *
 * Convenções:
 *  - guard:    componente real usado no roteador (App.tsx).
 *  - role:     papel mínimo necessário, na nomenclatura do app.
 *  - mfaAal2:  exige sessão AAL2 (DevRoute e AdminRoute aplicam).
 *  - rlsHelper: função SQL preferencial nas RLS policies relacionadas.
 *  - notes:    observações operacionais (histórico, escopo).
 */

export type RouteRole = 'admin' | 'authenticated' | 'dev' | 'public';
export type RouteGuard = 'AdminRoute' | 'DevRoute' | 'ProtectedRoute' | 'public';

export interface RbacRouteEntry {
  path: string;
  label: string;
  guard: RouteGuard;
  role: RouteRole;
  mfaAal2: boolean;
  rlsHelper?: string;
  notes?: string;
  category:
    | 'admin'
    | 'ai'
    | 'audit'
    | 'catalog'
    | 'connections'
    | 'ops'
    | 'public'
    | 'secrets'
    | 'telemetry'
    | 'user';
}

/** Lista canônica e ordenada das rotas do app. */
export const RBAC_ROUTES: RbacRouteEntry[] = [
  // ─── Públicas ─────────────────────────────────────────────────────────
  {
    path: '/login',
    label: 'Login',
    guard: 'public',
    role: 'public',
    mfaAal2: false,
    category: 'public',
  },
  {
    path: '/reset-password',
    label: 'Redefinir senha',
    guard: 'public',
    role: 'public',
    mfaAal2: false,
    category: 'public',
  },
  {
    path: '/approve/:token',
    label: 'Aprovação pública de orçamento',
    guard: 'public',
    role: 'public',
    mfaAal2: false,
    category: 'public',
  },
  {
    path: '/proposta/:token',
    label: 'Proposta pública',
    guard: 'public',
    role: 'public',
    mfaAal2: false,
    category: 'public',
  },
  {
    path: '/kit/:token',
    label: 'Kit público',
    guard: 'public',
    role: 'public',
    mfaAal2: false,
    category: 'public',
  },
  {
    path: '/dossie/:token',
    label: 'Dossiê público',
    guard: 'public',
    role: 'public',
    mfaAal2: false,
    category: 'public',
  },
  {
    path: '/auth/callback',
    label: 'Callback SSO',
    guard: 'public',
    role: 'public',
    mfaAal2: false,
    category: 'public',
  },

  // ─── Autenticadas (qualquer papel logado) ────────────────────────────
  {
    path: '/',
    label: 'Início / Catálogo',
    guard: 'ProtectedRoute',
    role: 'authenticated',
    mfaAal2: false,
    category: 'catalog',
  },
  {
    path: '/dashboard',
    label: 'Dashboard pessoal',
    guard: 'ProtectedRoute',
    role: 'authenticated',
    mfaAal2: false,
    category: 'user',
  },
  {
    path: '/produtos',
    label: 'Produtos',
    guard: 'ProtectedRoute',
    role: 'authenticated',
    mfaAal2: false,
    category: 'catalog',
  },
  {
    path: '/calendario-comemorativo',
    label: 'Calendário comemorativo',
    guard: 'ProtectedRoute',
    role: 'authenticated',
    mfaAal2: false,
    category: 'catalog',
    notes:
      'useCommemorativeCalendar + useProductsByCommemorativeDate + useCampaignHighlights; somente leitura do catálogo.',
  },
  {
    path: '/orcamentos',
    label: 'Orçamentos',
    guard: 'ProtectedRoute',
    role: 'authenticated',
    mfaAal2: false,
    category: 'user',
  },
  {
    path: '/pedidos/:id',
    label: 'Pedido (leitura)',
    guard: 'ProtectedRoute',
    role: 'authenticated',
    mfaAal2: false,
    category: 'user',
    notes:
      'Pedido criado por `convert_quote_to_order` a partir do orçamento aprovado; leitura de `orders` + `order_items` via useOrderView.',
  },
  {
    path: '/carrinhos',
    label: 'Carrinhos',
    guard: 'ProtectedRoute',
    role: 'authenticated',
    mfaAal2: false,
    category: 'user',
  },
  {
    path: '/favoritos',
    label: 'Favoritos',
    guard: 'ProtectedRoute',
    role: 'authenticated',
    mfaAal2: false,
    category: 'user',
  },
  {
    path: '/comparar',
    label: 'Comparador',
    guard: 'ProtectedRoute',
    role: 'authenticated',
    mfaAal2: false,
    category: 'user',
  },
  {
    path: '/colecoes',
    label: 'Coleções',
    guard: 'ProtectedRoute',
    role: 'authenticated',
    mfaAal2: false,
    category: 'user',
  },
  {
    path: '/estoque',
    label: 'Estoque',
    guard: 'ProtectedRoute',
    role: 'authenticated',
    mfaAal2: false,
    category: 'user',
  },
  {
    path: '/simulador-frete',
    label: 'Simulador de volumes de frete',
    guard: 'ProtectedRoute',
    role: 'authenticated',
    mfaAal2: false,
    category: 'user',
    notes:
      'Bloco F do plano de frete (etapas 54-57): simula caixas, pesos e volumes antes do orçamento.',
  },
  {
    path: '/inteligencia-comercial',
    label: 'Inteligência Comercial',
    guard: 'ProtectedRoute',
    role: 'authenticated',
    mfaAal2: false,
    category: 'user',
  },
  {
    path: '/ferramentas/bi',
    label: 'Business Intelligence',
    guard: 'ProtectedRoute',
    role: 'authenticated',
    mfaAal2: false,
    category: 'user',
  },
  {
    path: '/tendencias',
    label: 'Tendências',
    guard: 'ProtectedRoute',
    role: 'authenticated',
    mfaAal2: false,
    category: 'catalog',
  },

  // ─── Admin (gestão funcional, exige AAL2) ─────────────────────────────
  {
    path: '/admin/usuarios',
    label: 'Usuários',
    guard: 'AdminRoute',
    role: 'admin',
    mfaAal2: true,
    rlsHelper: "is_admin / has_role(_,'admin')",
    category: 'admin',
  },
  {
    path: '/admin/usuarios/promover',
    label: 'Promover usuário',
    guard: 'AdminRoute',
    role: 'admin',
    mfaAal2: true,
    rlsHelper: 'is_admin',
    category: 'admin',
    notes: 'Step-up de segurança aplicado no diálogo.',
  },
  {
    path: '/admin/cadastros',
    label: 'Cadastros',
    guard: 'AdminRoute',
    role: 'admin',
    mfaAal2: true,
    category: 'admin',
  },
  {
    path: '/admin/colaboradores',
    label: 'Colaboradores',
    guard: 'AdminRoute',
    role: 'admin',
    mfaAal2: true,
    category: 'admin',
    notes:
      'Leitura do banco do Departamento Pessoal pela edge `dp-colaboradores-bridge`; a tela nao escreve nada.',
  },
  {
    path: '/admin/categoria-a-revisar',
    label: 'Categoria a revisar',
    guard: 'AdminRoute',
    role: 'admin',
    mfaAal2: true,
    rlsHelper: 'is_admin_or_above',
    category: 'catalog',
    notes: 'fila pela RPC fn_produtos_categoria_a_revisar; grava products.category_id.',
  },
  {
    path: '/admin/frete',
    label: 'Parâmetros de frete',
    guard: 'AdminRoute',
    role: 'admin',
    mfaAal2: true,
    rlsHelper: 'is_admin',
    category: 'admin',
  },
  {
    path: '/admin/permissoes',
    label: 'Permissões',
    guard: 'AdminRoute',
    role: 'admin',
    mfaAal2: true,
    rlsHelper: 'is_admin',
    category: 'admin',
  },
  {
    path: '/admin/roles',
    label: 'Papéis',
    guard: 'AdminRoute',
    role: 'admin',
    mfaAal2: true,
    rlsHelper: 'is_admin',
    category: 'admin',
  },
  {
    path: '/admin/role-permissoes',
    label: 'Permissões de Papéis',
    guard: 'AdminRoute',
    role: 'admin',
    mfaAal2: true,
    rlsHelper: 'is_admin',
    category: 'admin',
  },
  {
    path: '/admin/temas',
    label: 'Skins / Temas',
    guard: 'ProtectedRoute',
    role: 'authenticated',
    mfaAal2: false,
    category: 'admin',
    notes: 'Preferência visual local (localStorage); qualquer usuário autenticado.',
  },
  {
    path: '/admin/kit-templates',
    label: 'Templates de Kit',
    guard: 'AdminRoute',
    role: 'admin',
    mfaAal2: true,
    category: 'admin',
  },
  {
    path: '/admin/video-variantes',
    label: 'Vídeos por variante',
    guard: 'AdminRoute',
    role: 'admin',
    mfaAal2: true,
    category: 'admin',
  },

  // ─── Dev / Técnicas (exigem AAL2 + role dev) ──────────────────────────
  {
    path: '/admin/seguranca',
    label: 'Segurança',
    guard: 'DevRoute',
    role: 'dev',
    mfaAal2: true,
    rlsHelper: 'can_view_audit_logs',
    category: 'audit',
    notes: 'admin_audit_log e RLS de baixo nível.',
  },
  {
    path: '/admin/seguranca-acesso',
    label: 'Acesso & Bots',
    guard: 'DevRoute',
    role: 'dev',
    mfaAal2: true,
    rlsHelper: 'can_view_audit_logs',
    category: 'audit',
    notes: 'ip_access_control, bot_detection_log, login_attempts.',
  },
  {
    path: '/admin/seguranca/chaves',
    label: 'Chaves & Secrets (MCP)',
    guard: 'DevRoute',
    role: 'dev',
    mfaAal2: true,
    rlsHelper: 'is_supervisor_or_above + audit',
    category: 'secrets',
  },
  {
    path: '/admin/conexoes',
    label: 'Conexões externas',
    guard: 'DevRoute',
    role: 'dev',
    mfaAal2: true,
    rlsHelper: 'can_view_connections / can_manage_connections',
    category: 'connections',
  },
  {
    path: '/admin/conexoes/status',
    label: 'Status de conexões',
    guard: 'DevRoute',
    role: 'dev',
    mfaAal2: true,
    rlsHelper: 'can_view_connections',
    category: 'connections',
  },
  {
    path: '/admin/telemetria',
    label: 'Telemetria',
    guard: 'DevRoute',
    role: 'dev',
    mfaAal2: true,
    rlsHelper: 'can_view_telemetry',
    category: 'telemetry',
  },
  {
    path: '/admin/diagnosticos',
    label: 'Diagnósticos do sistema',
    guard: 'DevRoute',
    role: 'dev',
    mfaAal2: true,
    category: 'telemetry',
    notes:
      'relatórios do registro em src/lib/diagnostics/registry.ts; cada RPC aplica o próprio guard, somente leitura, nenhuma RPC nova.',
  },
  {
    path: '/admin/ema-health',
    label: 'Saúde do pipeline EMA',
    guard: 'DevRoute',
    role: 'dev',
    mfaAal2: true,
    category: 'telemetry',
    notes: 'useEmaPipelineHealth; somente leitura do estado do pipeline.',
  },
  {
    path: '/admin/external-db',
    label: 'External DB',
    guard: 'DevRoute',
    role: 'dev',
    mfaAal2: true,
    rlsHelper: 'can_view_telemetry',
    category: 'ops',
  },
  {
    path: '/admin/rate-limit',
    label: 'Rate Limit',
    guard: 'DevRoute',
    role: 'dev',
    mfaAal2: true,
    rlsHelper: 'can_view_telemetry',
    category: 'ops',
  },
  {
    path: '/admin/infra-ops',
    label: 'Infra do Banco',
    guard: 'DevRoute',
    role: 'dev',
    mfaAal2: true,
    rlsHelper: 'can_view_telemetry',
    notes: 'Telemetria ops.* via RPC dev-gated fn_dev_ops_infra_telemetry (E30/E33/E40)',
    category: 'ops',
  },
  {
    path: '/admin/login-attempts',
    label: 'Tentativas de login',
    guard: 'DevRoute',
    role: 'dev',
    mfaAal2: true,
    rlsHelper: 'can_view_audit_logs',
    category: 'audit',
  },
  {
    path: '/admin/vinculos-vendedor-crm',
    label: 'Vínculos de vendedor (CRM)',
    guard: 'AdminRoute',
    role: 'admin',
    mfaAal2: true,
    rlsHelper:
      'is_admin_or_above nas RPCs fn_admin_*_crm_seller*; tabela crm_seller_identity_links deny-all',
    category: 'admin',
    notes:
      'cria/corrige/desfaz o mapeamento auth.users -> vendedor do CRM consumido pelo crm-db-bridge.',
  },
  {
    path: '/admin/limites-desconto',
    label: 'Limites de desconto',
    guard: 'AdminRoute',
    role: 'admin',
    mfaAal2: true,
    rlsHelper: 'is_admin_or_above em seller_discount_limits',
    category: 'admin',
    notes: 'teto de desconto por vendedor; alimenta as aprovações de desconto.',
  },
  {
    path: '/admin/sessoes',
    label: 'Sessões ativas',
    guard: 'DevRoute',
    role: 'dev',
    mfaAal2: true,
    rlsHelper: 'admin_active_sessions (RPC, admin/supervisor/dev)',
    category: 'audit',
    notes: 'lista auth.sessions vivas; revoga via manage-users revoke_sessions.',
  },
  {
    path: '/admin/dados-backend',
    label: 'Dados do backend',
    guard: 'AdminRoute',
    role: 'admin',
    mfaAal2: true,
    rlsHelper:
      'RLS de cada tabela decide as linhas; leitura apenas, colunas sensíveis filtradas no cliente',
    category: 'admin',
    notes:
      'viewer somente leitura de tabelas de apoio sem tela própria (src/lib/backend-data/groups); nenhuma RPC nova.',
  },
  {
    path: '/admin/embalagens',
    label: 'Embalagens do catálogo',
    guard: 'AdminRoute',
    role: 'admin',
    mfaAal2: true,
    rlsHelper: 'policies permissivas de SELECT em packagings/product_packaging_compatibility',
    category: 'catalog',
    notes:
      'le vw_packagings_catalog e vw_products_packaging_info (security_invoker) — nenhuma RPC nova.',
  },
  {
    path: '/admin/embalagens/ferramentas',
    label: 'Ferramentas de embalagem',
    guard: 'AdminRoute',
    role: 'admin',
    mfaAal2: true,
    rlsHelper:
      'fn_admin_discover_packagings (is_admin_or_above); fn_best_packaging_price e fn_count_products_by_packing (INVOKER, SELECT authenticated)',
    category: 'catalog',
    notes:
      'recorte por tipo de embalagem, recalculo de compatibilidades (RPC admin) e preco de fornecedor por embalagem.',
  },
  {
    path: '/admin/uso-do-catalogo',
    label: 'Uso do catálogo',
    guard: 'AdminRoute',
    role: 'admin',
    mfaAal2: true,
    category: 'catalog',
    notes: 'useCatalogUsageAnalytics; somente leitura, agregados de uso do catálogo.',
  },
  {
    path: '/admin/datas-comemorativas',
    label: 'Datas comemorativas (curadoria)',
    guard: 'AdminRoute',
    role: 'admin',
    mfaAal2: true,
    category: 'catalog',
    notes:
      'useCurationDates/useCurationDateColors/useCurationColorGroups/useCurationExclusions — curadoria das datas que alimentam /calendario-comemorativo.',
  },
  {
    path: '/admin/saude-banco',
    label: 'Saúde do banco',
    guard: 'DevRoute',
    role: 'dev',
    mfaAal2: true,
    rlsHelper: 'fn_system_health_overview (RPC SECURITY DEFINER, admin+)',
    category: 'audit',
    notes: 'checks estruturais apurados no banco; expõe summary_error quando o resumo falha.',
  },
  {
    path: '/admin/workflows',
    label: 'Workflows IA',
    guard: 'DevRoute',
    role: 'dev',
    mfaAal2: true,
    category: 'ai',
  },
  {
    path: '/admin/prompts-ia',
    label: 'Prompts IA',
    guard: 'DevRoute',
    role: 'dev',
    mfaAal2: true,
    category: 'ai',
  },
  {
    path: '/admin/consumo-ia',
    label: 'Consumo de IA',
    guard: 'DevRoute',
    role: 'dev',
    mfaAal2: true,
    rlsHelper: 'can_view_telemetry',
    category: 'ai',
  },
  {
    path: '/admin/validade-precos',
    label: 'Validade de preços',
    guard: 'DevRoute',
    role: 'dev',
    mfaAal2: true,
    category: 'ops',
  },
  {
    path: '/status',
    label: 'Status do sistema',
    guard: 'DevRoute',
    role: 'dev',
    mfaAal2: true,
    category: 'ops',
  },
  {
    path: '/external-db-test',
    label: 'Teste External DB',
    guard: 'DevRoute',
    role: 'dev',
    mfaAal2: true,
    category: 'ops',
  },
  {
    path: '/admin/rbac-rotas',
    label: 'Auditoria RBAC de Rotas',
    guard: 'DevRoute',
    role: 'dev',
    mfaAal2: true,
    category: 'audit',
    notes: 'Esta página.',
  },
  {
    path: '/admin/alertas',
    label: 'Alertas do Sistema',
    guard: 'AdminRoute',
    role: 'admin',
    mfaAal2: true,
    rlsHelper: 'is_admin_or_above',
    category: 'admin',
    notes:
      'RPC fn_system_alerts_list sobre a view v_system_alerts (src/hooks/admin/useSystemAlerts.ts:123).',
  },
  {
    path: '/admin/experiencia-usuario',
    label: 'Experiência do usuário',
    guard: 'AdminRoute',
    role: 'admin',
    mfaAal2: true,
    rlsHelper: 'is_admin_or_above',
    category: 'admin',
    notes:
      'frontend_telemetry: policy frontend_telemetry_admin_read (SELECT) e RPC fn_frontend_telemetry_overview (SECURITY INVOKER).',
  },
  // Oito entradas perdidas em merges "main wins" depois de as paginas terem
  // sido mergeadas: a pagina, o hook e o teste ficaram, o registro de RBAC
  // nao. Recuperadas dos commits originais (#4749, #4756, #4758, #4759,
  // #4761, #4765, #4497) mais /admin/curva-abc (#4490), que nunca existiu e
  // segue o padrao das irmas.
  {
    path: '/admin/seo-catalogo',
    label: 'SEO do catálogo',
    guard: 'AdminRoute',
    role: 'admin',
    mfaAal2: true,
    rlsHelper: 'is_admin_or_above (trava dentro das RPCs fn_seo_*)',
    notes:
      'Le vw_seo_dashboard / vw_products_seo_status via RPC SECURITY DEFINER; as views nao tem SELECT para authenticated.',
    category: 'catalog',
  },
  {
    path: '/admin/plano-compra-ruptura',
    label: 'Plano de Compra (Ruptura)',
    guard: 'AdminRoute',
    role: 'admin',
    mfaAal2: true,
    rlsHelper: 'is_admin (trava dentro das RPCs fn_rupture_*)',
    notes:
      'As views vw_rupture_* leem mv_stock_rupture_alert, sem SELECT para authenticated; leitura so por RPC SECURITY DEFINER.',
    category: 'ops',
  },
  {
    path: '/admin/novidades-pipeline',
    label: 'Esteira de Novidades',
    guard: 'AdminRoute',
    role: 'admin',
    mfaAal2: true,
    rlsHelper: 'is_admin_or_above (trava dentro das RPCs fn_novelt*)',
    notes:
      'product_novelties so tem policy de SELECT com is_active = true e nenhuma policy de UPDATE; historico e escrita so por RPC SECURITY DEFINER.',
    category: 'ops',
  },
  {
    path: '/admin/saude-fiscal',
    label: 'Saude fiscal do catalogo',
    guard: 'AdminRoute',
    role: 'admin',
    mfaAal2: true,
    rlsHelper:
      'product_fiscal_authenticated_select e auth_read_ncm_codes (SELECT para authenticated)',
    category: 'catalog',
    notes:
      'le product_fiscal, ncm_codes, products e suppliers — nenhuma RPC nova, nenhuma escrita.',
  },
  {
    path: '/admin/promessas-fornecedor',
    label: 'Promessas de reposicao do fornecedor',
    guard: 'AdminRoute',
    role: 'admin',
    mfaAal2: true,
    rlsHelper:
      "policy 'auth read events' (SELECT para authenticated) em supplier_replenishment_events",
    category: 'catalog',
    notes:
      'le supplier_replenishment_events, variant_supplier_sources, product_variants, products e v_suppliers_public — nenhuma RPC nova, nenhuma escrita.',
  },
  {
    path: '/admin/curva-abc',
    label: 'Curva ABC',
    guard: 'AdminRoute',
    role: 'admin',
    mfaAal2: true,
    rlsHelper: 'is_admin_or_above (trava dentro da RPC get_abc_curve)',
    notes:
      'Le a curva ABC pela RPC get_abc_curve (useAbcCurve); a #4490 nao trouxe entrada para esta matriz.',
    category: 'ops',
  },
  {
    path: '/admin/fila-imagens-asia',
    label: 'Fila de imagens Asia',
    guard: 'AdminRoute',
    role: 'admin',
    mfaAal2: true,
    rlsHelper: 'is_admin_or_above (dentro de fn_asia_image_queue_overview/requeue)',
    category: 'catalog',
    notes:
      'asia_image_import_queue tem RLS deny-all para authenticated; leitura e reprocessamento passam pelas RPC SECURITY DEFINER.',
  },
  {
    path: '/orcamentos/follow-ups',
    label: 'Follow-ups',
    guard: 'ProtectedRoute',
    role: 'authenticated',
    mfaAal2: false,
    category: 'user',
  },
];

/** Resumo agregado para cards de overview. */
export function summarizeRoutes(routes: RbacRouteEntry[] = RBAC_ROUTES) {
  const byRole = { public: 0, authenticated: 0, admin: 0, dev: 0 } as Record<RouteRole, number>;
  let mfa = 0;
  for (const r of routes) {
    byRole[r.role]++;
    if (r.mfaAal2) mfa++;
  }
  return { total: routes.length, byRole, mfa };
}

/**
 * Validação leve de consistência: rotas dev SEMPRE devem exigir AAL2
 * e usar o guard DevRoute. Retorna lista de inconsistências.
 */
export function findInconsistencies(routes: RbacRouteEntry[] = RBAC_ROUTES): string[] {
  const issues: string[] = [];
  for (const r of routes) {
    if (r.role === 'dev' && r.guard !== 'DevRoute') {
      issues.push(`${r.path}: role=dev mas guard=${r.guard}`);
    }
    if (r.role === 'dev' && !r.mfaAal2) {
      issues.push(`${r.path}: role=dev sem MFA/AAL2`);
    }
    if (r.role === 'admin' && !['AdminRoute', 'DevRoute'].includes(r.guard)) {
      issues.push(`${r.path}: role=admin mas guard=${r.guard}`);
    }
    if (r.role === 'admin' && !r.mfaAal2) {
      issues.push(`${r.path}: role=admin sem MFA/AAL2`);
    }
  }
  return issues;
}
