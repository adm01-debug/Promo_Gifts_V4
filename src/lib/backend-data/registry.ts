import type { BackendDataGroup, BackendDataTable } from './types';

export const BACKEND_DATA_GROUPS: BackendDataGroup[] = [
  {
    id: 'cadastros-papelaria',
    titulo: 'Papelaria e cadernos',
    descricao: 'Papéis, capas, encadernações e características dos cadernos.',
  },
  {
    id: 'cadastros-categorias',
    titulo: 'Categorias e atributos',
    descricao: 'Estrutura de categorias, atributos, cores, datas comemorativas e públicos.',
  },
  {
    id: 'embalagens-kits',
    titulo: 'Embalagens, kits e revistas',
    descricao: 'Compatibilidade de embalagens, componentes de kit e modelos de revista.',
  },
  {
    id: 'fornecedores',
    titulo: 'Fornecedores',
    descricao: 'Mapeamentos, conversões, prioridades de campo e lotes de importação.',
  },
  {
    id: 'pipeline',
    titulo: 'Pipeline de dados',
    descricao: 'Execuções, saúde, filas de imagem e vídeo e cobertura de qualidade.',
  },
  {
    id: 'seguranca-auditoria',
    titulo: 'Segurança e auditoria',
    descricao: 'Violações, trilhas de auditoria, limites de taxa, drift e testes de fumaça.',
  },
  {
    id: 'ia-custo',
    titulo: 'IA, custo e voz',
    descricao:
      'Chamadas de IA com custo e erro, provedores, modelos, cotas, roteamento e comandos de voz.',
  },
  {
    id: 'visoes',
    titulo: 'Visões prontas',
    descricao:
      'Visões do banco que já juntam catálogo, kits, embalagens, vídeos, novidades e sitemap.',
  },
  {
    id: 'catalogo-comercial',
    titulo: 'Catálogo e comercial',
    descricao: 'Preços de personalização, similaridade, desativações, SEO e documentação.',
  },
];

const modulos = import.meta.glob<{ default: BackendDataTable[] }>('./groups/*.ts', {
  eager: true,
});

/** Todas as tabelas registradas, uma só vez, ordenadas por grupo e título. */
export const BACKEND_DATA_TABLES: BackendDataTable[] = Object.values(modulos)
  .flatMap((m) => m.default)
  .sort(
    (a, b) => a.grupo.localeCompare(b.grupo, 'pt-BR') || a.titulo.localeCompare(b.titulo, 'pt-BR'),
  );

export function findBackendTable(tabela: string | null | undefined): BackendDataTable | undefined {
  if (!tabela) return undefined;
  return BACKEND_DATA_TABLES.find((t) => t.tabela === tabela);
}
