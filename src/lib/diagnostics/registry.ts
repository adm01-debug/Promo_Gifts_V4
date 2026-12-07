/**
 * Diagnósticos que o banco já calcula e que não tinham tela.
 *
 * Só entram funções `STABLE` sem argumento obrigatório: STABLE no Postgres não
 * pode escrever, então abrir a tela nunca altera dado. Cada função foi conferida
 * em `pg_proc` em 07/12/2026 — existe, é STABLE e tem EXECUTE para `authenticated`.
 */

export type DiagnosticoFormato = 'json' | 'tabela';
export type DiagnosticoGrupo = 'catalogo' | 'infraestrutura' | 'seguranca';

export interface BackendDiagnostico {
  /** Nome da função no schema `public`. */
  rpc: string;
  titulo: string;
  /** O que o resultado significa para o negócio. */
  descricao: string;
  grupo: DiagnosticoGrupo;
  formato: DiagnosticoFormato;
  /** `true` quando a função só responde para o papel `dev`. */
  apenasDev?: boolean;
}

export const DIAGNOSTICO_GRUPOS: Array<{ id: DiagnosticoGrupo; titulo: string }> = [
  { id: 'catalogo', titulo: 'Qualidade do catálogo' },
  { id: 'infraestrutura', titulo: 'Infraestrutura e pipeline' },
  { id: 'seguranca', titulo: 'Segurança e permissões' },
];

export const BACKEND_DIAGNOSTICOS: BackendDiagnostico[] = [
  {
    rpc: 'fn_categories_health_check',
    titulo: 'Saúde das categorias',
    descricao: 'Checagens da árvore de categorias: órfãs, sem produto, caminho quebrado.',
    grupo: 'catalogo',
    formato: 'tabela',
  },
  {
    rpc: 'fn_audit_category_health',
    titulo: 'Categorias por nível',
    descricao: 'Cada categoria com nível, contagem de produtos e sinais de problema.',
    grupo: 'catalogo',
    formato: 'tabela',
  },
  {
    rpc: 'fn_color_health_full',
    titulo: 'Saúde das cores',
    descricao: 'Variantes sem cor resolvida, cores órfãs e sinônimos pendentes.',
    grupo: 'catalogo',
    formato: 'tabela',
  },
  {
    rpc: 'get_classify_functions',
    titulo: 'Classificadores de produto',
    descricao: 'Quais classificadores automáticos existem e quais estão ligados.',
    grupo: 'catalogo',
    formato: 'tabela',
  },
  {
    rpc: 'get_ai_generation_stats',
    titulo: 'Geração de conteúdo por IA',
    descricao: 'Quanto conteúdo de produto a IA já gerou e o que ainda falta.',
    grupo: 'catalogo',
    formato: 'json',
  },
  {
    rpc: 'get_trending_products',
    titulo: 'Produtos em alta',
    descricao: 'Produtos com mais procura no período, para priorizar oferta e estoque.',
    grupo: 'catalogo',
    formato: 'tabela',
  },
  {
    rpc: 'fn_check_coverage_regression',
    titulo: 'Queda de cobertura por fornecedor',
    descricao: 'Fornecedor cuja cobertura de dados caiu em relação aos últimos 7 dias.',
    grupo: 'infraestrutura',
    formato: 'tabela',
  },
  {
    rpc: 'fn_index_usage_report',
    titulo: 'Uso dos índices do banco',
    descricao: 'Índices por tamanho e leituras — mostra índice que só ocupa espaço.',
    grupo: 'infraestrutura',
    formato: 'tabela',
  },
  {
    rpc: 'get_app_health_summary',
    titulo: 'Saúde da aplicação',
    descricao: 'Resumo de erros e lentidão vistos pelos usuários na última janela.',
    grupo: 'infraestrutura',
    formato: 'json',
  },
  {
    rpc: 'get_platform_failure_metrics',
    titulo: 'Falhas de plataforma',
    descricao: 'Falhas por serviço externo na última janela, para cobrar do fornecedor.',
    grupo: 'infraestrutura',
    formato: 'json',
  },
  {
    rpc: 'get_webhook_delivery_summary',
    titulo: 'Entrega de webhooks',
    descricao: 'Webhooks enviados e recebidos, por origem e resultado.',
    grupo: 'infraestrutura',
    formato: 'tabela',
  },
  {
    rpc: 'fn_dev_medallion_health',
    titulo: 'Camadas de dados (bronze, prata, ouro)',
    descricao: 'Cobertura de cada camada do pipeline de dados de produto.',
    grupo: 'infraestrutura',
    formato: 'json',
    apenasDev: true,
  },
  {
    rpc: 'check_hardening_status',
    titulo: 'Endurecimento de segurança',
    descricao: 'Checagens de segurança do banco e o que ainda está em aberto.',
    grupo: 'seguranca',
    formato: 'json',
  },
  {
    rpc: 'audit_security_definer_acl',
    titulo: 'Funções com permissão elevada',
    descricao: 'Funções SECURITY DEFINER com permissão mais ampla do que deveriam ter.',
    grupo: 'seguranca',
    formato: 'tabela',
  },
  {
    rpc: 'rls_matrix_export',
    titulo: 'Matriz de proteção por linha (RLS)',
    descricao: 'Estado da proteção por linha em cada tabela, com políticas e papéis.',
    grupo: 'seguranca',
    formato: 'json',
  },
  {
    rpc: 'get_full_scope_grants',
    titulo: 'Permissões amplas concedidas',
    descricao: 'Quem recebeu permissão ampla de acesso e desde quando.',
    grupo: 'seguranca',
    formato: 'json',
  },
];

/** Diagnósticos que o papel atual pode pedir. */
export function diagnosticosVisiveis(isDev: boolean): BackendDiagnostico[] {
  return BACKEND_DIAGNOSTICOS.filter((d) => isDev || !d.apenasDev);
}
