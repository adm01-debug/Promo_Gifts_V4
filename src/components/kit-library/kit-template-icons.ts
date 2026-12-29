import {
  Award,
  Briefcase,
  Coffee,
  Crown,
  Flame,
  Gift,
  Heart,
  Laptop,
  Leaf,
  Moon,
  Package,
  Rocket,
  Sparkles,
  Star,
  Sun,
  Trophy,
  Users,
  Zap,
  type LucideIcon,
} from 'lucide-react';

/**
 * Ícones permitidos nos templates de kit.
 *
 * Uma lista explícita mantém a seleção armazenada no banco determinística e
 * permite que o bundler elimine os demais ícones. Importar `* as Lucide`
 * preservava todos os exports da biblioteca (mais de 600 kB) no login.
 */
export const KIT_TEMPLATE_ICONS = {
  Package,
  Gift,
  Heart,
  Star,
  Crown,
  Sparkles,
  Briefcase,
  Coffee,
  Laptop,
  Leaf,
  Trophy,
  Users,
} satisfies Record<string, LucideIcon>;

export const KIT_TEMPLATE_ICON_NAMES = Object.keys(KIT_TEMPLATE_ICONS) as Array<
  keyof typeof KIT_TEMPLATE_ICONS
>;

/**
 * Ícones que a edge `kit-identity-suggest` pode devolver (contrato ICONS de lá).
 * O mapa de templates acima é a lista do seletor; a sugestão usa um conjunto maior,
 * e sem este mapa ícones válidos (Rocket, Sun, Moon, Zap, Flame, Award) caíam
 * silenciosamente no Package.
 */
const IDENTITY_SUGGESTION_ONLY_ICONS = {
  Rocket,
  Sun,
  Moon,
  Zap,
  Flame,
  Award,
} as const;

export function getKitIdentitySuggestionIcon(name: string | null | undefined): LucideIcon {
  const doCatalogo = KIT_TEMPLATE_ICONS[name as keyof typeof KIT_TEMPLATE_ICONS];
  if (doCatalogo) return doCatalogo;
  const extra = IDENTITY_SUGGESTION_ONLY_ICONS[name as keyof typeof IDENTITY_SUGGESTION_ONLY_ICONS];
  return extra ?? Package;
}

export function getKitTemplateIcon(name: string | null | undefined): LucideIcon {
  return KIT_TEMPLATE_ICONS[name as keyof typeof KIT_TEMPLATE_ICONS] ?? Package;
}
