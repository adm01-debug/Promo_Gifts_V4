/**
 * ProductPropertiesChips — "Características" do produto (propriedades normalizadas de
 * `product_properties` via RPC `fn_get_product_properties`), agrupadas por categoria.
 * Vazio ou erro → não renderiza nada (bloco opcional da página de produto).
 */
import type { ComponentType } from 'react';
import {
  Activity,
  Anchor,
  Award,
  Beer,
  Bluetooth,
  Book,
  Check,
  CircleArrowUp,
  CircleCheck,
  Circle,
  Disc,
  Droplet,
  File,
  FileText,
  Flag,
  Flame,
  Funnel,
  Gift,
  Globe,
  Grid3x3,
  HardDrive,
  Headphones,
  Layers,
  Leaf,
  Lightbulb,
  Magnet,
  Maximize,
  Medal,
  Minimize,
  Minimize2,
  Minus,
  Monitor,
  Move,
  Paperclip,
  Pencil,
  Recycle,
  RefreshCw,
  RotateCw,
  Ruler,
  Scissors,
  Shield,
  Shirt,
  ShoppingBag,
  Smartphone,
  Snowflake,
  Square,
  SquarePen,
  Sun,
  Tablet,
  Target,
  TextAlignStart,
  Thermometer,
  ToggleRight,
  TreePine,
  Trees,
  Umbrella,
  Usb,
  Utensils,
  Volume2,
  Wifi,
  Zap,
  type LucideProps,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useProductProperties, type ProductProperty } from '@/hooks/products/useProductProperties';

type IconComponent = ComponentType<LucideProps>;

/** `property_definitions.icon_code` (kebab-case do lucide, nomes antigos incluídos) -> ícone. */
const ICONS: Record<string, IconComponent> = {
  activity: Activity,
  anchor: Anchor,
  award: Award,
  beer: Beer,
  bluetooth: Bluetooth,
  book: Book,
  check: Check,
  'arrow-up-circle': CircleArrowUp,
  'check-circle': CircleCheck,
  circle: Circle,
  disc: Disc,
  droplet: Droplet,
  file: File,
  'file-text': FileText,
  filter: Funnel,
  flag: Flag,
  flame: Flame,
  gift: Gift,
  globe: Globe,
  grid: Grid3x3,
  'hard-drive': HardDrive,
  headphones: Headphones,
  layers: Layers,
  leaf: Leaf,
  lightbulb: Lightbulb,
  magnet: Magnet,
  maximize: Maximize,
  medal: Medal,
  minimize: Minimize,
  'minimize-2': Minimize2,
  minus: Minus,
  monitor: Monitor,
  move: Move,
  paperclip: Paperclip,
  recycle: Recycle,
  'refresh-cw': RefreshCw,
  'rotate-cw': RotateCw,
  ruler: Ruler,
  scissors: Scissors,
  shield: Shield,
  shirt: Shirt,
  'shopping-bag': ShoppingBag,
  smartphone: Smartphone,
  snowflake: Snowflake,
  square: Square,
  sun: Sun,
  tablet: Tablet,
  target: Target,
  thermometer: Thermometer,
  'toggle-right': ToggleRight,
  tree: TreePine,
  trees: Trees,
  umbrella: Umbrella,
  usb: Usb,
  utensils: Utensils,
  'volume-2': Volume2,
  wifi: Wifi,
  zap: Zap,
  'align-left': TextAlignStart,
  edit: SquarePen,
  'edit-2': Pencil,
};

const CATEGORY_LABEL: Record<string, string> = {
  feature: 'Funcionalidades',
  notebook: 'Caderno',
  material: 'Material',
  certification: 'Certificações',
  thermal: 'Térmicos',
  writing: 'Escrita',
  electronics: 'Eletrônicos',
  sustainability: 'Sustentabilidade',
  packaging: 'Embalagem',
  legal: 'Legal',
  origin: 'Origem',
};
const OTHER = 'Outras características';

export interface PropertyChip {
  code: string;
  label: string;
  iconCode: string | null;
  isThermal: boolean;
}
export interface PropertyGroup {
  label: string;
  chips: PropertyChip[];
}

/** Valor só entra no rótulo quando é texto/número legível (ignora null, "true" e JSON de swatch). */
function readableValue(value: string | null): string | null {
  const v = value?.trim();
  if (!v || v.toLowerCase() === 'true' || v.toLowerCase() === 'false') return null;
  if (v.startsWith('[') || v.startsWith('{')) return null;
  return v;
}

export function groupProperties(props: ProductProperty[]): PropertyGroup[] {
  const groups = new Map<string, PropertyChip[]>();
  const seen = new Set<string>();
  for (const p of props) {
    if (seen.has(p.code)) continue;
    seen.add(p.code);
    const key = p.category?.toLowerCase() ?? '';
    const groupLabel = CATEGORY_LABEL[key] ?? OTHER;
    const value = readableValue(p.value);
    const name = p.name?.trim() || p.code;
    const label = value && value.toLowerCase() !== name.toLowerCase() ? `${name}: ${value}` : name;
    const list = groups.get(groupLabel) ?? [];
    list.push({ code: p.code, label, iconCode: p.iconCode, isThermal: p.isThermal });
    groups.set(groupLabel, list);
  }
  return [...groups.entries()].map(([label, chips]) => ({ label, chips }));
}

export function ProductPropertiesChips({
  productId,
  className,
}: {
  productId: string | undefined;
  className?: string;
}) {
  const { data, isLoading, isError } = useProductProperties(productId);

  if (isLoading) {
    return (
      <Skeleton className={cn('h-8 w-full', className)} data-testid="product-properties-loading" />
    );
  }
  if (isError || !data || data.length === 0) return null;

  const groups = groupProperties(data);
  return (
    <div className={cn('space-y-2', className)} data-testid="product-properties">
      <h4 className="text-xs font-bold uppercase tracking-wide text-foreground xl:text-sm">
        Características
      </h4>
      {groups.map((g) => (
        <div key={g.label} className="space-y-1">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            {g.label}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {g.chips.map((c) => {
              const Icon = (c.iconCode && ICONS[c.iconCode]) || Circle;
              return (
                <Badge
                  key={c.code}
                  variant="secondary"
                  className="gap-1 rounded-full px-2.5 py-0.5 text-[11px]"
                >
                  <Icon className="h-3 w-3" aria-hidden="true" />
                  {c.label}
                  {c.isThermal && (
                    <span className="ml-1 rounded bg-primary/10 px-1 text-[9px] font-semibold text-primary">
                      Térmico
                    </span>
                  )}
                </Badge>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
