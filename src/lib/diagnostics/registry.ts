/**
 * Diagnósticos que o banco já calcula e que não tinham tela.
 *
 * Critério para entrar: a função não escreve e não exige argumento. Cada uma foi
 * conferida em `pg_proc` em 07/12/2026 — existe, tem EXECUTE para `authenticated`
 * e todos os argumentos têm valor padrão. As marcadas como `STABLE` não podem
 * escrever por definição do Postgres; as `VOLATILE` são relatórios cujo corpo foi
 * lido e não tem `INSERT`/`UPDATE`/`DELETE`/`REFRESH` (em
 * `fn_deploy_readiness_check` essas palavras aparecem só no texto das
 * recomendações). Abrir a tela nunca altera dado.
 *
 * Todas as 30 foram executadas em produção com `set local role authenticated`
 * e devolveram resultado sem erro. Esse teste derrubou três candidatas, que
 * por isso não estão aqui: `fn_system_health_summary` (42P01, procura a tabela
 * `_bkp_kit_dims_20260619`, que não existe mais), `get_abc_curve` (42703,
 * procura `product_variants.price_1`, coluna que não existe mais) e
 * `get_sitemap_public`, que devolve o mesmo que a view `vw_sitemap_all` já
 * registrada na Central de dados.
 */

export type DiagnosticoFormato = 'json' | 'tabela';
export type DiagnosticoGrupo = 'catalogo' | 'infraestrutura' | 'seguranca' | 'uso';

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
  { id: 'uso', titulo: 'Uso e conversão' },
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
    rpc: 'check_image_quality_report',
    titulo: 'Qualidade das imagens',
    descricao: 'Produto sem imagem, imagem fora de padrão e arquivo quebrado no catálogo.',
    grupo: 'catalogo',
    formato: 'tabela',
  },
  {
    rpc: 'check_video_health',
    titulo: 'Saúde dos vídeos',
    descricao: 'Vídeos ligados ao produto, pendentes e com erro, por categoria de métrica.',
    grupo: 'catalogo',
    formato: 'tabela',
  },
  {
    rpc: 'fn_relatorio_cores_pendentes',
    titulo: 'Cores pendentes de cadastro',
    descricao: 'Cor que aparece no fornecedor e ainda não existe no cadastro, com quantidade.',
    grupo: 'catalogo',
    formato: 'tabela',
  },
  {
    rpc: 'fn_pipeline_status',
    titulo: 'Andamento do pipeline de dados',
    descricao: 'Etapas concluídas, em andamento, com erro e qual é a próxima da fila.',
    grupo: 'infraestrutura',
    formato: 'tabela',
  },
  {
    rpc: 'fn_video_queue_stats',
    titulo: 'Fila de vídeos do fornecedor',
    descricao: 'Fila de download e envio de vídeo do fornecedor padrão: feito, pendente e erro.',
    grupo: 'infraestrutura',
    formato: 'tabela',
  },
  {
    rpc: 'get_automation_stats',
    titulo: 'Automações por fornecedor',
    descricao: 'Quanto as automações de importação já processaram, somando todos os fornecedores.',
    grupo: 'infraestrutura',
    formato: 'tabela',
  },
  {
    rpc: 'fn_deploy_readiness_check',
    titulo: 'Pronto para publicar',
    descricao: 'Onze checagens que travam publicação: cron, órfãos, estoque, RLS, NCM e alertas.',
    grupo: 'infraestrutura',
    formato: 'tabela',
  },
  {
    rpc: 'fn_capacity_forecast',
    titulo: 'Projeção de crescimento (90 dias)',
    descricao: 'Para onde cada volume do banco cresce em 90 dias no ritmo atual.',
    grupo: 'infraestrutura',
    formato: 'tabela',
  },
  {
    rpc: 'fn_get_conversion_funnel',
    titulo: 'Funil de conversão (todos os usuários)',
    descricao:
      'Busca, visualização, orçamento e pedido nos últimos 30 dias, somando a equipe toda.',
    grupo: 'uso',
    formato: 'json',
    apenasDev: true,
  },
  {
    rpc: 'fn_get_navigation_patterns',
    titulo: 'Caminhos de navegação (todos os usuários)',
    descricao: 'Telas e botões mais usados nos últimos 30 dias, somando a equipe toda.',
    grupo: 'uso',
    formato: 'json',
    apenasDev: true,
  },
  {
    rpc: 'fn_get_reposicao_metrics',
    titulo: 'Reposição: números do período',
    descricao:
      'Quantos produtos voltaram ao estoque, de quais fornecedores e em quanto tempo, nos últimos 30 dias.',
    grupo: 'catalogo',
    formato: 'json',
  },
  {
    rpc: 'fn_rupture_by_level',
    titulo: 'Ruptura por nível de alerta',
    descricao:
      'Cada variante em risco com nível, cobertura em dias, consumo diário, gap de unidades e valor em estoque.',
    grupo: 'catalogo',
    formato: 'tabela',
  },
  {
    rpc: 'fn_test_dimension_parsers',
    titulo: 'Autoteste dos leitores de medida',
    descricao:
      'Roda os casos de teste dos leitores de dimensão do fornecedor e diz quais passam e quais falham.',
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
    rpc: 'get_step_up_audit',
    titulo: 'Trilha de confirmação em duas etapas',
    descricao:
      'Quem pediu confirmação extra para uma ação sensível, quando, e se passou ou falhou.',
    grupo: 'seguranca',
    formato: 'json',
    apenasDev: true,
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
