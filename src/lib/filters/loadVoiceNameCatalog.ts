import { fetchPromobrindCategories } from '@/lib/external-db/products-detail';
import { materialService } from '@/services/materialService';
import type { VoiceNameCatalog } from './resolveVoiceNames';

export async function loadVoiceNameCatalog(): Promise<VoiceNameCatalog> {
  const [categories, groups, types] = await Promise.all([
    fetchPromobrindCategories(),
    materialService.getGroups(),
    materialService.getTypes(),
  ]);
  return {
    categories,
    materialGroups: (groups?.groups ?? []).map((g) => ({ slug: g.slug, name: g.name })),
    materialTypes: types?.types ?? [],
  };
}
