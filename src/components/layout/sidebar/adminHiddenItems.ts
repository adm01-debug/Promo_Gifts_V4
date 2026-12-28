import { ArrowRightLeft, KeyRound, ListChecks, Shield, Video, Webhook } from 'lucide-react';
import type { NavItem } from './SidebarNavGroup';

/**
 * Telas com rota que não tinham item de menu. Quem não pode abrir não vê o
 * item: o filtro segue `restricted-routes` além de `adminOnly`/`devOnly`.
 */
export const adminHiddenItems: NavItem[] = [
  {
    icon: Shield,
    label: 'Papéis',
    href: '/admin/roles',
    adminOnly: true,
    tooltip: 'Consulte e ajuste os papéis que existem no sistema.',
  },
  {
    icon: KeyRound,
    label: 'Permissões',
    href: '/admin/permissoes',
    adminOnly: true,
    tooltip: 'Cadastre o que pode ser feito em cada parte do sistema.',
  },
  {
    icon: ListChecks,
    label: 'Permissões por Papel',
    href: '/admin/role-permissoes',
    adminOnly: true,
    tooltip: 'Escolha o que cada papel pode fazer.',
  },
  {
    icon: Video,
    label: 'Vídeos por Variante',
    href: '/admin/video-variantes',
    adminOnly: true,
    tooltip: 'Ligue cada vídeo à variante certa do produto.',
  },
  {
    icon: ArrowRightLeft,
    label: 'Migração de Papéis',
    href: '/admin/seguranca/migracao-papeis',
    devOnly: true,
    tooltip: 'Acompanhe a troca dos papéis antigos pelos novos.',
  },
  {
    icon: Webhook,
    label: 'Retornos do CRM',
    href: '/admin/v4-callbacks',
    devOnly: true,
    tooltip: 'Veja o que o CRM devolveu e reprocesse o que falhou.',
  },
];
