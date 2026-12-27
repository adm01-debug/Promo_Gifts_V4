import {
  Activity,
  BarChart3,
  Brain,
  Target,
  Users,
} from 'lucide-react';
import type { NavGroup } from './SidebarNavGroup';

/**
 * Grupo "Insights" do menu lateral.
 * Extraído de `SidebarReorganized.tsx` para manter o arquivo principal abaixo
 * do limite de 500 linhas exigido pelo gate `check-file-size-baseline.mjs`.
 * O objeto é o mesmo que estava inline, linha por linha.
 */
export const intelligenceGroup: NavGroup = {
  id: 'intelligence',
  label: 'Insights',
  icon: Brain,
  defaultOpen: false,
  items: [
    {
      icon: Target,
      label: 'Meu Painel',
      href: '/dashboard',
      tooltip: 'Acompanhe sua meta de vendas, atalhos e próximas datas num só lugar.',
    },
    {
      icon: Users,
      label: 'Clientes',
      href: '/clientes',
      tourId: 'clients',
      tooltip: 'Consulte a carteira de clientes, o histórico e as preferências de cada um.',
    },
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
    // Item de menu perdido junto com a rota da Curva ABC (#4490).
    {
      icon: BarChart3,
      label: 'Curva ABC',
      href: '/admin/curva-abc',
      adminOnly: true,
      tooltip: 'Veja quais produtos concentram o dinheiro do catálogo.',
    },
  ],
};
