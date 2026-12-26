import type { BackendDataTable } from '../types';

const tabelas: BackendDataTable[] = [
  {
    tabela: 'attribute_definitions',
    titulo: 'Definições de atributo',
    descricao: 'Atributos que um produto pode ter (capacidade, voltagem, material).',
    grupo: 'cadastros-categorias',
  },
  {
    tabela: 'attribute_groups',
    titulo: 'Grupos de atributo',
    descricao: 'Agrupamento dos atributos nas fichas e filtros.',
    grupo: 'cadastros-categorias',
  },
  {
    tabela: 'property_definitions',
    titulo: 'Definições de propriedade',
    descricao: 'Propriedades técnicas lidas dos fornecedores e normalizadas.',
    grupo: 'cadastros-categorias',
  },
  {
    tabela: 'category_ancestors',
    titulo: 'Ancestrais de categoria',
    descricao: 'Caminho completo de cada categoria até a raiz.',
    grupo: 'cadastros-categorias',
  },
  // NÃO REINCLUIR `category_relationships` sem antes trazer a tabela de volta para
  // `public`: ela saiu em 20260620150000_faxina_tier1_archive_orphan_tables.sql. O
  // PostgREST só expõe `public`, e `archive` não tem nem USAGE para
  // authenticated/anon/service_role — a entrada virava item de menu que só devolve erro.
  // `src/integrations/supabase/types.ts` ainda a lista por estar defasado; o banco é a
  // fonte de verdade.
  // ATENÇÃO (medido em produção em 18/12/2026): `archive.category_relationships` tem
  // **267 linhas** de categorias relacionadas já curadas — o dado NÃO se perdeu, está
  // parado no schema `archive`. Nenhum código deste repositório lê essa tabela hoje
  // (busca em src/, supabase/functions/, api/, scripts/ e e2e/), então tirar o item do
  // menu não causa regressão; mas trazê-la de volta exige um consumidor e é DDL de
  // produção (REGRA #7).
  {
    tabela: 'category_accessory_categories',
    titulo: 'Categorias de acessório',
    descricao: 'Quais categorias funcionam como acessório de outra.',
    grupo: 'cadastros-categorias',
  },
  {
    tabela: 'category_colors',
    titulo: 'Cores por categoria',
    descricao: 'Cores que a categoria usa para agrupar produtos.',
    grupo: 'cadastros-categorias',
  },
  {
    tabela: 'category_commemorative_dates',
    titulo: 'Datas por categoria',
    descricao: 'Datas comemorativas ligadas a cada categoria.',
    grupo: 'cadastros-categorias',
  },
  {
    tabela: 'category_copywriting_config',
    titulo: 'Texto comercial por categoria',
    descricao: 'Configuração de copy usada na geração de descrições.',
    grupo: 'cadastros-categorias',
  },
  {
    tabela: 'category_target_audiences',
    titulo: 'Públicos por categoria',
    descricao: 'Públicos-alvo associados a cada categoria.',
    grupo: 'cadastros-categorias',
  },
  {
    tabela: 'category_variation_types',
    titulo: 'Variações por categoria',
    descricao: 'Tipos de variação (cor, tamanho) aceitos em cada categoria.',
    grupo: 'cadastros-categorias',
  },
  {
    tabela: 'commemorative_date_colors',
    titulo: 'Cores de datas comemorativas',
    descricao: 'Cor associada a cada data comemorativa.',
    grupo: 'cadastros-categorias',
  },
  {
    tabela: 'color_synonym_map',
    titulo: 'Sinônimos de cor',
    descricao: 'De-para entre nomes de cor dos fornecedores e a cor padrão.',
    grupo: 'cadastros-categorias',
  },
  {
    tabela: 'feminine_color_config',
    titulo: 'Cores do público feminino',
    descricao: 'Cores que classificam um produto como linha feminina.',
    grupo: 'cadastros-categorias',
  },
  {
    tabela: 'eco_material_config',
    titulo: 'Materiais ecológicos',
    descricao: 'Materiais que classificam um produto como ecológico.',
    grupo: 'cadastros-categorias',
  },
  {
    tabela: 'material_equivalences',
    titulo: 'Equivalências de material',
    descricao: 'De-para entre nomes de material dos fornecedores e o material padrão.',
    grupo: 'cadastros-categorias',
  },
];

export default tabelas;
