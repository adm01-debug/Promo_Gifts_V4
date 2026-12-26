import {
  Package,
  Truck,
  Palette,
  ImageOff,
  Boxes,
  ClipboardCheck,
  Tags,
  Layers,
  HelpCircle,
  PackageX,
  FolderOpen,
  Database,
  ShieldCheck,
} from 'lucide-react';
import type { NavItem } from './SidebarNavGroup';

/** Filhos do grupo "Cadastros" do menu admin (extraído para manter o Sidebar abaixo do limite de linhas). */
export const cadastrosNavItems: NavItem[] = [
  {
    icon: Package,
    label: 'Produtos',
    href: '/admin/cadastros?tab=products',
    tooltip: 'Cadastre e edite os produtos que aparecem no catálogo de vendas.',
  },
  {
    icon: Truck,
    label: 'Fornecedores',
    href: '/admin/cadastros?tab=suppliers',
    tooltip: 'Gerencie seus parceiros e prazos para prometer entregas com confiança.',
  },
  {
    icon: Palette,
    label: 'Gravação',
    href: '/admin/cadastros?tab=personalizacao',
    tooltip: 'Configure técnicas e cores de gravação para precificar a personalização.',
  },
  {
    icon: ImageOff,
    label: 'Produtos sem foto',
    href: '/admin/produtos-sem-foto',
    tooltip: 'Veja os produtos que estão à venda sem nenhuma imagem e corrija.',
  },
  {
    icon: FolderOpen,
    label: 'Categoria a revisar',
    href: '/admin/categoria-a-revisar',
    tooltip: 'Escolha a subcategoria final dos produtos parados em categoria-mãe.',
  },
  {
    icon: ShieldCheck,
    label: 'Portão de publicação',
    href: '/admin/portao-publicacao',
    tooltip:
      'Veja os produtos novos do fornecedor que estão fora do site por falta de foto ou preço.',
  },
  {
    icon: Boxes,
    label: 'Caixas de transporte',
    href: '/admin/cadastros?tab=caixas',
    tooltip: 'Cadastre as caixas de envio para o sistema calcular volumes e frete.',
  },
  {
    icon: ClipboardCheck,
    label: 'Qualidade',
    href: '/admin/cadastros?tab=qualidade',
    tooltip: 'Veja quanto do catálogo está com foto, medida, peso e NCM preenchidos.',
  },
  {
    icon: Tags,
    label: 'Tags automáticas',
    href: '/admin/tags-automaticas',
    tooltip: 'Edite as regras que colocam tags nos produtos sozinhas e reaplique ao catálogo.',
  },
  {
    icon: Layers,
    label: 'Grupos de similares',
    href: '/admin/grupos-similares',
    tooltip: 'Ajuste os grupos de produtos equivalentes que viram alternativas no produto.',
  },
  {
    icon: HelpCircle,
    label: 'FAQ dos produtos',
    href: '/admin/faqs',
    tooltip: 'Cadastre as perguntas frequentes mostradas na página do produto.',
  },
  {
    icon: PackageX,
    label: 'Descontinuados',
    href: '/admin/descontinuados',
    tooltip: 'Veja o que está sem estoque e retire do catálogo com aprovação.',
  },
  {
    icon: Database,
    label: 'Dados do backend',
    href: '/admin/dados-backend',
    tooltip: 'Consulte as tabelas de apoio do banco: cadastros, pipeline, segurança e catálogo.',
  },
];
