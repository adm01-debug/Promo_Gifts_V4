/**
 * Kit Maker Guide Content
 * Texto real por capítulo para o KitMakerGuideDialog — substitui o antigo
 * atalho que reabria sempre o mesmo KitOnboardingTour genérico.
 */

export type KitMakerGuideChapterId =
  'ai' | 'box' | 'estimate' | 'items' | 'paths' | 'personalization' | 'summary';

export interface KitMakerGuideChapter {
  id: KitMakerGuideChapterId;
  title: string;
  content: string;
}

export const KIT_MAKER_GUIDE_CHAPTERS: KitMakerGuideChapter[] = [
  {
    id: 'items',
    title: 'Itens',
    content:
      'Busque produtos por nome ou SKU e use os filtros de categoria, material, preço, personalizável e medidas conhecidas para reduzir o catálogo. ' +
      'Produtos sem estoque continuam na lista, no fim dela. ' +
      'As sugestões inteligentes recomendam itens complementares à sua composição atual. ' +
      'Alterne entre grade e lista, e adicione ou remova produtos com um clique — a lateral mostra o kit sendo montado em tempo real.',
  },
  {
    id: 'box',
    title: 'Caixa',
    content:
      'As caixas recomendadas consideram compatibilidade de dimensões e ocupação estimada da sua composição. ' +
      'A carga que cada caixa suporta não é informada no catálogo: confira o peso antes de fechar. ' +
      'Filtros avançados (dimensões, preço, tipo, acabamento e material) ajudam a restringir a busca a embalagens compatíveis. ' +
      'Compare até 3 caixas lado a lado antes de decidir, ou avance sem escolher uma agora e volte depois.',
  },
  {
    id: 'personalization',
    title: 'Personalização',
    content:
      'Configure técnica de gravação, área de aplicação e cores para a caixa e para cada item do kit. ' +
      'O preview ao vivo na lateral mostra o resultado conforme você ajusta cada opção, para conferir antes de avançar.',
  },
  {
    id: 'summary',
    title: 'Revisão',
    content:
      'Confira a saúde da composição — compatibilidade, ocupação, margem e disponibilidade de estoque — antes de fechar o kit. ' +
      'Exporte um PDF para compartilhar ou envie a composição direto para um orçamento.',
  },
  {
    id: 'paths',
    title: 'Dois percursos',
    content:
      'Começar pelos itens: use quando o cliente já disse o que quer receber. Exemplo: escolha caderno, caneta e garrafa e depois veja quais caixas comportam o conjunto. ' +
      'Começar pela caixa: use quando a embalagem já está definida. Exemplo: escolha a caixa presente e ligue "Apenas itens que cabem" para montar o conteúdo dentro dela.',
  },
  {
    id: 'estimate',
    title: 'Estimativa e confirmação',
    content:
      'Ocupação e compatibilidade são estimativas feitas com as medidas do catálogo, não um teste físico de encaixe: o selo PENDENTE pede conferência. ' +
      'Exemplo: um item sem medidas cadastradas aparece como pendente mesmo que caiba na prática. ' +
      'Preço e estoque são conferidos de novo ao reabrir um kit salvo e ao criar o orçamento, que nasce como rascunho. ' +
      'Personalização sem preço fica como pendente, nunca como zero.',
  },
  {
    id: 'ai',
    title: 'IA',
    content:
      'Descreva a ocasião, o público ou a verba em uma frase e a IA sugere uma composição completa de itens e caixa. ' +
      'Revise a sugestão e aplique com um clique para continuar ajustando manualmente a partir dela.',
  },
];

export function getKitMakerGuideChapter(
  id: KitMakerGuideChapterId,
): KitMakerGuideChapter | undefined {
  return KIT_MAKER_GUIDE_CHAPTERS.find((chapter) => chapter.id === id);
}
