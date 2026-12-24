import type { BackendDataTable } from '../types';

const tabelas: BackendDataTable[] = [
  {
    tabela: 'pipeline_control',
    titulo: 'Controle do pipeline',
    descricao: 'Interruptores e estado geral do pipeline de dados.',
    grupo: 'pipeline',
  },
  {
    tabela: 'pipeline_run_log',
    titulo: 'Execuções do pipeline',
    descricao: 'Cada execução do pipeline, com início, fim e resultado.',
    grupo: 'pipeline',
    decrescente: true,
  },
  {
    tabela: 'pipeline_health_log',
    titulo: 'Saúde do pipeline',
    descricao: 'Verificações de saúde do pipeline ao longo do tempo.',
    grupo: 'pipeline',
    decrescente: true,
  },
  {
    tabela: 'pipeline_known_issues',
    titulo: 'Problemas conhecidos',
    descricao: 'Problemas do pipeline já identificados e seu estado.',
    grupo: 'pipeline',
  },
  {
    tabela: 'import_pipeline_steps',
    titulo: 'Etapas do pipeline',
    descricao: 'Etapas que compõem cada importação.',
    grupo: 'pipeline',
  },
  {
    tabela: 'ingestion_run_log',
    titulo: 'Execuções de ingestão',
    descricao: 'Registro de cada ingestão de dados de fornecedor.',
    grupo: 'pipeline',
    decrescente: true,
  },
  {
    tabela: 'classify_functions_registry',
    titulo: 'Funções de classificação',
    descricao: 'Funções que classificam produtos e se estão ligadas ou desligadas.',
    grupo: 'pipeline',
  },
  {
    tabela: 'auto_tag_rules',
    titulo: 'Regras de etiqueta automática',
    descricao: 'Regras que aplicam etiquetas a produtos sem intervenção manual.',
    grupo: 'pipeline',
  },
  {
    tabela: 'medallion_coverage_snapshots',
    titulo: 'Cobertura das camadas',
    descricao: 'Fotografia da cobertura de dados nas camadas bronze, prata e ouro.',
    grupo: 'pipeline',
    decrescente: true,
  },
  {
    tabela: 'qa_image_coverage_log',
    titulo: 'Cobertura de imagens',
    descricao: 'Verificações de produtos sem imagem ou com imagem ruim.',
    grupo: 'pipeline',
    decrescente: true,
  },
  {
    tabela: 'image_types',
    titulo: 'Tipos de imagem',
    descricao: 'Tipos de imagem aceitos (principal, detalhe, ambientada).',
    grupo: 'pipeline',
  },
  {
    tabela: 'asia_image_import_queue',
    titulo: 'Fila de imagens (Ásia)',
    descricao: 'Imagens do fornecedor Ásia aguardando importação.',
    grupo: 'pipeline',
  },
  {
    tabela: 'asia_upload_mapping',
    titulo: 'Mapa de envio (Ásia)',
    descricao: 'Ligação entre arquivos enviados e produtos da Ásia.',
    grupo: 'pipeline',
  },
  {
    tabela: 'xbz_gallery_staging',
    titulo: 'Galeria XBZ em staging',
    descricao: 'Imagens XBZ aguardando conferência antes de publicar.',
    grupo: 'pipeline',
  },
  {
    tabela: 'xbz_upload_mapping',
    titulo: 'Mapa de envio (XBZ)',
    descricao: 'Ligação entre arquivos enviados e produtos da XBZ.',
    grupo: 'pipeline',
  },
  {
    tabela: 'video_types',
    titulo: 'Tipos de vídeo',
    descricao: 'Tipos de vídeo aceitos no catálogo.',
    grupo: 'pipeline',
  },
  {
    tabela: 'video_import_queue',
    titulo: 'Fila de vídeos',
    descricao: 'Vídeos aguardando importação.',
    grupo: 'pipeline',
  },
  {
    tabela: 'video_validation_log',
    titulo: 'Validação de vídeos',
    descricao: 'Resultado da validação de cada vídeo importado.',
    grupo: 'pipeline',
    decrescente: true,
  },
  {
    tabela: 'video_sim_results',
    titulo: 'Similaridade de vídeos',
    descricao: 'Resultados da comparação de vídeos para achar duplicados.',
    grupo: 'pipeline',
  },
];

export default tabelas;
