import type { BackendDataTable } from '../types';

const tabelas: BackendDataTable[] = [
  {
    tabela: 'supplier_categories',
    titulo: 'Categorias do fornecedor',
    descricao: 'Categorias como o fornecedor as cadastra.',
    grupo: 'fornecedores',
  },
  {
    tabela: 'supplier_category_mappings',
    titulo: 'Mapa de categorias',
    descricao: 'De-para entre categoria do fornecedor e categoria do catálogo.',
    grupo: 'fornecedores',
  },
  {
    tabela: 'supplier_subtype_category_map',
    titulo: 'Mapa de subtipos',
    descricao: 'De-para entre subtipo do fornecedor e categoria do catálogo.',
    grupo: 'fornecedores',
  },
  {
    tabela: 'supplier_field_mappings',
    titulo: 'Mapa de campos',
    descricao: 'Qual campo do fornecedor alimenta qual campo do catálogo.',
    grupo: 'fornecedores',
  },
  // NÃO REINCLUIR `supplier_field_priority`: a tabela saiu de `public` para o schema
  // `archive` em 20260620150000_faxina_tier1_archive_orphan_tables.sql (0 linhas, 0
  // escritas em toda a vida do banco). O PostgREST só expõe `public`, e `archive` não
  // tem nem USAGE para authenticated/anon/service_role — a entrada virava item de menu
  // que só devolve erro. `src/integrations/supabase/types.ts` ainda a lista por estar
  // defasado; o banco é a fonte de verdade.
  {
    tabela: 'supplier_value_mappings',
    titulo: 'Mapa de valores',
    descricao: 'De-para de valores (cor, material) entre fornecedor e catálogo.',
    grupo: 'fornecedores',
  },
  {
    tabela: 'supplier_unit_conversions',
    titulo: 'Conversões de unidade',
    descricao: 'Conversões aplicadas às unidades enviadas pelos fornecedores.',
    grupo: 'fornecedores',
  },
  {
    tabela: 'supplier_sub_brands',
    titulo: 'Submarcas',
    descricao: 'Submarcas de cada fornecedor.',
    grupo: 'fornecedores',
  },
  {
    tabela: 'supplier_video_requirements',
    titulo: 'Exigências de vídeo',
    descricao: 'Requisitos de vídeo por fornecedor.',
    grupo: 'fornecedores',
  },
  {
    tabela: 'supplier_import_batches',
    titulo: 'Lotes de importação',
    descricao: 'Cada carga de dados recebida de um fornecedor.',
    grupo: 'fornecedores',
    decrescente: true,
  },
  {
    tabela: 'supplier_customization_options_raw',
    titulo: 'Opções de personalização (bruto)',
    descricao: 'Opções de gravação como o fornecedor as informou.',
    grupo: 'fornecedores',
  },
  {
    tabela: 'spot_typecode_map',
    titulo: 'Códigos de tipo (Spot)',
    descricao: 'De-para dos códigos de tipo do fornecedor Spot.',
    grupo: 'fornecedores',
  },
  {
    tabela: 'spot_health_log',
    titulo: 'Saúde da integração Spot',
    descricao: 'Verificações periódicas da integração com a Spot.',
    grupo: 'fornecedores',
    decrescente: true,
  },
  {
    tabela: 'spot_stock_collect_log',
    titulo: 'Coletas de estoque (Spot)',
    descricao: 'Registro de cada coleta de estoque feita na Spot.',
    grupo: 'fornecedores',
    decrescente: true,
  },
];

export default tabelas;
