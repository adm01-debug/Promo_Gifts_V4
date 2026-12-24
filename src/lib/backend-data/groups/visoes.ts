import type { BackendDataTable } from '../types';

/**
 * Visões do banco (`view`) que nenhuma tela do app lia.
 *
 * Diferente das tabelas, uma visão já vem com os dados juntados — catálogo com
 * categoria e material, kit com componente, produto com embalagem. Todas as 23
 * foram conferidas em 07/12/2026 com `set local role authenticated`: executam
 * sem erro e têm SELECT para `authenticated`. Em `v_top_patterns` e
 * `vw_novelties_home_highlights` o banco não tem nenhuma linha hoje, então a
 * tela abre vazia até o pipeline gravar algo.
 *
 * Ficaram de fora de propósito:
 * - `vw_rupture_confidence_audit`, `vw_rupture_gap_purchase` e
 *   `vw_rupture_live_divergence`: dependem da matview `mv_stock_rupture_alert`,
 *   que não tem SELECT para `authenticated`, então a leitura estoura
 *   "permission denied" — a tela só funcionaria depois de um GRANT.
 * - `v_product_active_badge`, `vw_product_notebook_complete` e
 *   `vw_products_commercial_packing`: mesmo problema com a tabela `suppliers`.
 * - `vw_variant_sale_prices` e `v_my_markup_config`: expõem custo e markup, que
 *   esta tela não mostra (mesma regra que já exclui `markup_configurations`).
 */
const tabelas: BackendDataTable[] = [
  {
    tabela: 'bi_quotes_summary',
    titulo: 'Orçamentos por vendedor e mês',
    descricao:
      'Quantidade, receita, ticket médio, desconto médio e dias até fechar, por vendedor e por mês.',
    grupo: 'visoes',
    ordenarPor: 'month',
    decrescente: true,
  },
  {
    tabela: 'somarcas_catalogo_publico',
    titulo: 'Catálogo público SoMarcas',
    descricao:
      'O catálogo como o parceiro SoMarcas recebe: foto, categorias, gravação, mínimo e preço com e sem gravação.',
    grupo: 'visoes',
    ordenarPor: 'atualizado_em',
    decrescente: true,
  },
  {
    tabela: 'v_category_keywords',
    titulo: 'Palavras-chave por categoria',
    descricao:
      'Cada palavra que a busca associa a uma categoria, com o caminho completo da categoria.',
    grupo: 'visoes',
    ordenarPor: 'category_name',
  },
  {
    tabela: 'v_color_nuances_public',
    titulo: 'Nuances de cor publicadas',
    descricao: 'As nuances de cor que o site mostra no filtro, na ordem em que aparecem.',
    grupo: 'visoes',
    ordenarPor: 'sort_order',
  },
  {
    tabela: 'v_kit_component_print_areas_public',
    titulo: 'Áreas de gravação dos componentes de kit',
    descricao:
      'Onde cada componente de kit pode ser gravado, com medida máxima, formato e se a área é curva.',
    grupo: 'visoes',
    ordenarPor: 'location_order',
  },
  {
    tabela: 'v_kit_component_skus',
    titulo: 'SKUs dos componentes de kit',
    descricao:
      'A ligação entre o SKU do kit, o SKU do componente e a cor, com imagem e tipo de componente.',
    grupo: 'visoes',
    ordenarPor: 'parent_sku',
  },
  {
    tabela: 'v_kit_max_quantity',
    titulo: 'Quantos kits o estoque permite',
    descricao:
      'Quantos kits dá para montar com o estoque atual e qual componente é o gargalo de cada kit.',
    grupo: 'visoes',
    ordenarPor: 'max_kits_possiveis',
    decrescente: true,
  },
  {
    tabela: 'v_personalization_techniques_public',
    titulo: 'Técnicas de personalização publicadas',
    descricao: 'As técnicas de gravação que o site oferece e quais precisam da contagem de cores.',
    grupo: 'visoes',
    ordenarPor: 'name',
  },
  {
    tabela: 'v_product_videos_ready',
    titulo: 'Vídeos prontos para publicar',
    descricao:
      'Vídeos já processados na Cloudflare com embed, HLS, thumbnail e GIF, ligados ao produto.',
    grupo: 'visoes',
    ordenarPor: 'uploaded_at',
    decrescente: true,
  },
  {
    tabela: 'v_products_complete',
    titulo: 'Produto com categoria e material',
    descricao:
      'Cada produto com o caminho da categoria, a categoria-mãe e a lista de materiais já resolvidos.',
    grupo: 'visoes',
    ordenarPor: 'updated_at',
    decrescente: true,
  },
  {
    tabela: 'v_products_kit_builder',
    titulo: 'Produtos disponíveis para montar kit',
    descricao:
      'Os produtos que o montador de kit pode usar, com cores, imagens, medidas internas e volume.',
    grupo: 'visoes',
    ordenarPor: 'name',
  },
  {
    tabela: 'v_site_products_public',
    titulo: 'Produtos como o site publica',
    descricao:
      'O produto do jeito que vai para o site: imagens, textos de IA, cores, materiais e medidas.',
    grupo: 'visoes',
    ordenarPor: 'created_at',
    decrescente: true,
  },
  {
    tabela: 'v_tags_public',
    titulo: 'Tags publicadas',
    descricao: 'As tags que o site mostra, com cor, descrição e quantas vezes cada uma é usada.',
    grupo: 'visoes',
    ordenarPor: 'usage_count',
    decrescente: true,
  },
  {
    tabela: 'v_top_patterns',
    titulo: 'Padrões de URL mais vistos',
    descricao:
      'Formatos de URL que o importador reconhece, com quantas vezes apareceram e exemplos de domínio.',
    grupo: 'visoes',
    ordenarPor: 'usage_count',
    decrescente: true,
  },
  {
    tabela: 'v_videos_with_urls',
    titulo: 'Vídeos com link e resolução',
    descricao:
      'Todos os vídeos com duração, resolução, status na Cloudflare e os links de embed e thumbnail.',
    grupo: 'visoes',
    ordenarPor: 'product_name',
  },
  {
    tabela: 'vw_novelties_home_highlights',
    titulo: 'Novidades destacadas na home',
    descricao:
      'As novidades marcadas para a home, com preço, fornecedor e quantos dias faltam para expirar.',
    grupo: 'visoes',
    ordenarPor: 'detected_at',
    decrescente: true,
  },
  {
    tabela: 'vw_product_all_packaging_options',
    titulo: 'Todas as embalagens de cada produto',
    descricao:
      'Cada embalagem que serve no produto, com encaixe, folga, preço adicional e se é a recomendada.',
    grupo: 'visoes',
    ordenarPor: 'product_sku',
  },
  {
    tabela: 'vw_product_availability',
    titulo: 'Disponibilidade e próximas entradas',
    descricao:
      'Estoque atual de cada variante e as três próximas entradas previstas, com data e quantidade.',
    grupo: 'visoes',
    ordenarPor: 'last_sync_at',
    decrescente: true,
  },
  {
    tabela: 'vw_product_color_category_links',
    titulo: 'Cores ligadas a categorias',
    descricao:
      'Qual cor de qual variante está ligada a qual categoria de cor, e se é a ligação principal.',
    grupo: 'visoes',
    ordenarPor: 'link_created_at',
    decrescente: true,
  },
  {
    tabela: 'vw_product_novelties_active',
    titulo: 'Novidades ativas',
    descricao:
      'Toda novidade ainda válida, com fornecedor, origem, estoque e quantos dias faltam para expirar.',
    grupo: 'visoes',
    ordenarPor: 'detected_at',
    decrescente: true,
  },
  {
    tabela: 'vw_product_packaging_options',
    titulo: 'Embalagens compatíveis por produto',
    descricao:
      'A relação produto–embalagem com medidas internas e externas, preço adicional e nº de fornecedores.',
    grupo: 'visoes',
    ordenarPor: 'product_name',
  },
  {
    tabela: 'vw_products_with_properties',
    titulo: 'Produtos com propriedades',
    descricao:
      'As propriedades de cada produto já agrupadas, com quantas são e se há propriedade térmica ou premium.',
    grupo: 'visoes',
    ordenarPor: 'property_count',
    decrescente: true,
  },
  {
    tabela: 'vw_sitemap_all',
    titulo: 'Sitemap completo',
    descricao:
      'Toda URL que entra no sitemap: tipo, caminho, título, prioridade, frequência e última alteração.',
    grupo: 'visoes',
    ordenarPor: 'lastmod',
    decrescente: true,
  },
];

export default tabelas;
