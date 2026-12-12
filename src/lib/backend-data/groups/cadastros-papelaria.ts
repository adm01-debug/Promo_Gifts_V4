import type { BackendDataTable } from '../types';

const tabelas: BackendDataTable[] = [
  {
    tabela: 'binding_types',
    titulo: 'Tipos de encadernação',
    descricao: 'Modelos de encadernação usados em cadernos e agendas.',
    grupo: 'cadastros-papelaria',
  },
  {
    tabela: 'binding_colors',
    titulo: 'Cores de encadernação',
    descricao: 'Cores disponíveis para espiral, wire-o e costura.',
    grupo: 'cadastros-papelaria',
  },
  {
    tabela: 'cover_types',
    titulo: 'Tipos de capa',
    descricao: 'Capa dura, flexível, semirrígida e demais formatos.',
    grupo: 'cadastros-papelaria',
  },
  {
    tabela: 'cover_materials',
    titulo: 'Materiais de capa',
    descricao: 'Materiais de revestimento das capas (sintético, papel, tecido).',
    grupo: 'cadastros-papelaria',
  },
  {
    tabela: 'cover_finishes',
    titulo: 'Acabamentos de capa',
    descricao: 'Acabamentos aplicados à capa (fosco, brilho, soft touch).',
    grupo: 'cadastros-papelaria',
  },
  {
    tabela: 'paper_colors',
    titulo: 'Cores de papel',
    descricao: 'Cores de miolo disponíveis para cadernos.',
    grupo: 'cadastros-papelaria',
  },
  {
    tabela: 'paper_formats',
    titulo: 'Formatos de papel',
    descricao: 'Formatos padrão de miolo (A4, A5, A6 e especiais).',
    grupo: 'cadastros-papelaria',
  },
  {
    tabela: 'paper_rulings',
    titulo: 'Pautas de papel',
    descricao: 'Tipos de pauta do miolo (liso, pautado, quadriculado, pontilhado).',
    grupo: 'cadastros-papelaria',
  },
  {
    tabela: 'paper_weights',
    titulo: 'Gramaturas de papel',
    descricao: 'Gramaturas de miolo oferecidas pelos fornecedores.',
    grupo: 'cadastros-papelaria',
  },
  {
    tabela: 'notebook_features',
    titulo: 'Características de caderno',
    descricao: 'Lista mestra de características (elástico, bolso, marcador).',
    grupo: 'cadastros-papelaria',
  },
  {
    tabela: 'product_notebook_features',
    titulo: 'Características por produto',
    descricao: 'Quais características cada caderno do catálogo possui.',
    grupo: 'cadastros-papelaria',
  },
  {
    tabela: 'product_notebook_specs',
    titulo: 'Especificações de caderno',
    descricao: 'Ficha técnica de cada caderno: miolo, capa, folhas, formato.',
    grupo: 'cadastros-papelaria',
  },
];

export default tabelas;
