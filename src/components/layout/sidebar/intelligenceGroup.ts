import { Activity, Brain } from 'lucide-react';
import type { NavGroup } from './SidebarNavGroup';

/**
 * Grupo "Insights" do menu lateral, extraído de `SidebarReorganized.tsx`
 * para respeitar o limite de 500 linhas do gate de tamanho de arquivo.
 */
export const intelligenceGroup: NavGroup = {
  id: 'intelligence',
  label: 'Insights',
  icon: Brain,
  defaultOpen: false,
  items: [
    {
      icon: Brain,
      label: 'Inteligência de Mercado',
      href: '/inteligencia-comercial',
      tooltip: 'Descubra os produtos mais procurados e venda o que está bombando agora.',
    },
    // NOTE: '/estoque' removido deste grupo -- duplicata com catalog/Estoque.
    // href único por item evita que computeOpenGroups abra dois grupos simultaneamente
    // (root cause do stack overflow em 25/05/2026).
    {
      icon: Activity,
      label: 'Tendências',
      href: '/tendencias',
      tooltip: 'Acompanhe o que está em alta e antecipe a próxima campanha do seu cliente.',
    },
  ],
};
