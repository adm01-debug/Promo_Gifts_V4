import type { BackendDataTable } from '../types';

const tabelas: BackendDataTable[] = [
  {
    tabela: 'product_customization_prices',
    titulo: 'Preços de personalização',
    descricao: 'Preço de gravação por produto, técnica e faixa de quantidade.',
    grupo: 'catalogo-comercial',
  },
  {
    tabela: 'product_print_positions',
    titulo: 'Posições de gravação',
    descricao: 'Posições onde cada produto pode receber gravação.',
    grupo: 'catalogo-comercial',
  },
  {
    tabela: 'personalization_technique_mappings',
    titulo: 'Mapa de técnicas',
    descricao: 'De-para entre técnica do fornecedor e técnica oficial.',
    grupo: 'catalogo-comercial',
  },
  {
    tabela: 'product_similarity_groups',
    titulo: 'Grupos de similaridade',
    descricao: 'Grupos de produtos parecidos entre si.',
    grupo: 'catalogo-comercial',
  },
  {
    tabela: 'product_similarity_group_members',
    titulo: 'Membros dos grupos',
    descricao: 'Quais produtos pertencem a cada grupo de similaridade.',
    grupo: 'catalogo-comercial',
  },
  {
    tabela: 'product_ai_history',
    titulo: 'Histórico de conteúdo por IA',
    descricao: 'Versões anteriores dos textos gerados por IA para cada produto.',
    grupo: 'catalogo-comercial',
    decrescente: true,
  },
  {
    tabela: 'product_deactivation_requests',
    titulo: 'Pedidos de desativação',
    descricao: 'Solicitações para tirar produtos do catálogo e sua aprovação.',
    grupo: 'catalogo-comercial',
    decrescente: true,
  },
  {
    tabela: 'product_faqs',
    titulo: 'Perguntas frequentes',
    descricao: 'Perguntas e respostas cadastradas por produto.',
    grupo: 'catalogo-comercial',
  },
  {
    tabela: 'produtos_padronizacao_variantes',
    titulo: 'Variantes padronizadas',
    descricao: 'Variantes de produto já padronizadas.',
    grupo: 'catalogo-comercial',
  },
  {
    tabela: 'produtos_site_padronizacao',
    titulo: 'Produtos do site padronizados',
    descricao: 'Produtos vindos do site do fornecedor já padronizados.',
    grupo: 'catalogo-comercial',
  },
  {
    tabela: 'b2b_collections',
    titulo: 'Coleções B2B',
    descricao: 'Coleções montadas para clientes corporativos.',
    grupo: 'catalogo-comercial',
  },
  {
    tabela: 'b2b_collection_products',
    titulo: 'Produtos das coleções B2B',
    descricao: 'Produtos de cada coleção B2B.',
    grupo: 'catalogo-comercial',
  },
  {
    tabela: 'mockup_credits',
    titulo: 'Créditos de mockup',
    descricao: 'Saldo de créditos de geração de mockup por usuário.',
    grupo: 'catalogo-comercial',
  },
  {
    tabela: 'mockup_credit_transactions',
    titulo: 'Movimento de créditos de mockup',
    descricao: 'Cada débito e crédito de mockup.',
    grupo: 'catalogo-comercial',
    decrescente: true,
  },
  // NÃO REINCLUIR `notification_templates` sem antes trazer a tabela de volta para
  // `public`: ela saiu em 20260620150000_faxina_tier1_archive_orphan_tables.sql e o
  // PostgREST só expõe `public`.
  // ATENÇÃO (medido em produção em 18/12/2026): `archive.notification_templates` tem
  // **7 modelos ativos** em PT-BR (quote_approved, new_order, mockup_ready,
  // payment_confirmed, payment_failed, org_invite, user_added_to_org), semeados em
  // 03/01/2026 — o dado NÃO se perdeu. E `supabase/functions/send-notification/index.ts:76`
  // passou a lê-la em 2026-12-11 (recurso `template_code`), então esse caminho nasceu
  // inoperante. A volta para `public` está na migration 20261226130000 (PR própria,
  // porque é DDL de produção — REGRA #7); quando ela for aplicada, este item pode
  // voltar ao menu.
  {
    tabela: 'dashboard_insights_cache',
    titulo: 'Cache de insights',
    descricao: 'Insights do painel já calculados e guardados.',
    grupo: 'catalogo-comercial',
  },
  {
    tabela: 'seo_redirects',
    titulo: 'Redirecionamentos de SEO',
    descricao: 'Redirecionamentos de URLs antigas para as novas.',
    grupo: 'catalogo-comercial',
  },
  {
    tabela: 'sm_category_pages',
    titulo: 'Páginas de categoria do site',
    descricao: 'Páginas de categoria lidas do site do fornecedor.',
    grupo: 'catalogo-comercial',
  },
  {
    tabela: 'sm_site_url_map',
    titulo: 'Mapa de URLs do site',
    descricao: 'URLs do site do fornecedor já descobertas.',
    grupo: 'catalogo-comercial',
  },
  // NÃO REINCLUIR `sm_worker_partitions` nem `system_changelog` sem antes trazer as
  // tabelas de volta para `public`: as duas saíram em
  // 20260620150000_faxina_tier1_archive_orphan_tables.sql. O PostgREST só expõe `public`,
  // e `archive` não tem nem USAGE para authenticated/anon/service_role — as entradas
  // viravam itens de menu que só devolvem erro.
  // `src/integrations/supabase/types.ts` ainda as lista por estar defasado; o banco é a
  // fonte de verdade.
  // ATENÇÃO (medido em produção em 18/12/2026): `archive.system_changelog` tem **33
  // linhas** e `archive.sm_worker_partitions` **10** — o dado NÃO se perdeu, está parado
  // em `archive`. Nenhum código deste repositório lê as duas hoje (busca em src/,
  // supabase/functions/, api/, scripts/ e e2e/), então tirar os itens do menu não causa
  // regressão; trazê-las de volta é DDL de produção (REGRA #7).
  {
    tabela: 'system_documentation',
    titulo: 'Documentação do sistema',
    descricao: 'Páginas de documentação mantidas no banco.',
    grupo: 'catalogo-comercial',
  },
];

export default tabelas;
