import type { KitCardData } from '@/components/kit-library/KitCard';
import type { KitTemplateRow } from '@/hooks/kit-builder/useKitTemplates';

export function getItemsCount(items: unknown): number {
  if (!Array.isArray(items)) return 0;
  return items.reduce((sum: number, it: unknown) => {
    const obj = it as { quantity?: number };
    return sum + (obj?.quantity ?? 1);
  }, 0);
}

/** Cartão de um modelo do sistema na biblioteca. O número de usos é só para admin. */
export function templateToCard(t: KitTemplateRow, isAdmin: boolean): KitCardData {
  return {
    id: t.id,
    name: t.name,
    description: t.description,
    tag: t.tag,
    color: t.color,
    icon: t.icon,
    totalPrice: Number(t.total_price),
    itemsCount: getItemsCount(t.items_data),
    badge: t.usage_count >= 5 ? 'Popular' : t.category,
    usageBadge: isAdmin ? `${t.usage_count} uso${t.usage_count === 1 ? '' : 's'}` : undefined,
    coverImageUrl: t.cover_image_url,
  };
}
