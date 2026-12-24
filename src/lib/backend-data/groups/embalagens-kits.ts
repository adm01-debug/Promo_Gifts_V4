import type { BackendDataTable } from '../types';

const tabelas: BackendDataTable[] = [
  {
    tabela: 'packaging_types',
    titulo: 'Tipos de embalagem',
    descricao: 'Caixas, sacolas, tubos e demais formatos de embalagem.',
    grupo: 'embalagens-kits',
  },
  {
    tabela: 'packaging_compatibility_config',
    titulo: 'Regras de compatibilidade',
    descricao: 'Regras que dizem qual embalagem serve para qual tipo de produto.',
    grupo: 'embalagens-kits',
  },
  {
    tabela: 'product_packaging',
    titulo: 'Embalagem do produto',
    descricao: 'Dados de embalagem de transporte de cada produto.',
    grupo: 'embalagens-kits',
  },
  {
    tabela: 'product_packagings',
    titulo: 'Embalagens vinculadas',
    descricao: 'Embalagens vinculadas a cada produto do catálogo.',
    grupo: 'embalagens-kits',
  },
  {
    tabela: 'product_included_packagings',
    titulo: 'Embalagens que acompanham',
    descricao: 'Embalagem que já vem incluída com o produto.',
    grupo: 'embalagens-kits',
  },
  {
    tabela: 'included_packaging_print_areas',
    titulo: 'Áreas de gravação da embalagem',
    descricao: 'Áreas onde a embalagem inclusa aceita personalização.',
    grupo: 'embalagens-kits',
  },
  {
    tabela: 'included_packaging_techniques',
    titulo: 'Técnicas da embalagem',
    descricao: 'Técnicas de gravação aceitas pela embalagem inclusa.',
    grupo: 'embalagens-kits',
  },
  {
    tabela: 'supplier_packagings',
    titulo: 'Embalagens dos fornecedores',
    descricao: 'Embalagens como o fornecedor as descreve, antes da padronização.',
    grupo: 'embalagens-kits',
  },
  {
    tabela: 'kit_component_types',
    titulo: 'Tipos de componente de kit',
    descricao: 'Peças que podem entrar em um kit (garrafa, caderno, caneta).',
    grupo: 'embalagens-kits',
  },
  {
    tabela: 'kit_component_variant_skus',
    titulo: 'SKUs dos componentes',
    descricao: 'Variantes de cada componente de kit e seus códigos.',
    grupo: 'embalagens-kits',
  },
  {
    tabela: 'kit_component_padronizacao',
    titulo: 'Componentes padronizados',
    descricao: 'Componentes de kit já padronizados e prontos para uso.',
    grupo: 'embalagens-kits',
  },
  {
    tabela: 'kit_component_enrichment_raw',
    titulo: 'Componentes — dados brutos',
    descricao: 'Dados brutos de enriquecimento dos componentes de kit.',
    grupo: 'embalagens-kits',
  },
  {
    tabela: 'kit_component_ficha_staging',
    titulo: 'Componentes — fichas em staging',
    descricao: 'Fichas de componente aguardando conferência.',
    grupo: 'embalagens-kits',
  },
  {
    tabela: 'kit_ficha_session_log',
    titulo: 'Sessões de ficha de kit',
    descricao: 'Histórico das sessões de preenchimento de ficha de kit.',
    grupo: 'embalagens-kits',
    decrescente: true,
  },
  {
    tabela: 'kit_save_requests',
    titulo: 'Pedidos de salvar kit',
    descricao: 'Solicitações de gravação de kit, com chave de idempotência.',
    grupo: 'embalagens-kits',
    decrescente: true,
  },
  {
    tabela: 'kit_typical_dims',
    titulo: 'Dimensões típicas de kit',
    descricao: 'Dimensões de referência usadas para estimar caixa e frete.',
    grupo: 'embalagens-kits',
  },
  {
    tabela: 'magazine_templates_catalog',
    titulo: 'Modelos de revista',
    descricao: 'Modelos de diagramação disponíveis para as revistas.',
    grupo: 'embalagens-kits',
  },
  {
    tabela: 'magazine_view_rollup_watermark',
    titulo: "Marca d'água de visualizações",
    descricao: 'Controle de até onde as visualizações de revista foram consolidadas.',
    grupo: 'embalagens-kits',
  },
];

export default tabelas;
