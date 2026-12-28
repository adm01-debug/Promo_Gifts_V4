/**
 * A voz devolve o NOME da categoria e do material; o catálogo filtra por id de
 * categoria e por slug de grupo/tipo de material. Sem correspondência, o termo
 * volta em `unmatched` para virar busca por texto.
 */
export interface VoiceNameCatalog {
  categories: ReadonlyArray<{ id: string; name: string }>;
  materialGroups: ReadonlyArray<{ slug: string; name: string }>;
  materialTypes: ReadonlyArray<{ slug: string; name: string }>;
}

export interface ResolvedVoiceNames {
  categoryId?: string;
  materialGroup?: string;
  materialType?: string;
  unmatched: string[];
}

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/s$/, '');
}

function findByName<T extends { name: string }>(list: ReadonlyArray<T>, spoken: string) {
  const wanted = normalize(spoken);
  return list.find((item) => normalize(item.name) === wanted);
}

export function resolveVoiceNames(
  spoken: { category?: string; material?: string },
  catalog: VoiceNameCatalog,
): ResolvedVoiceNames {
  const out: ResolvedVoiceNames = { unmatched: [] };
  if (spoken.category) {
    const category = findByName(catalog.categories, spoken.category);
    if (category) out.categoryId = category.id;
    else out.unmatched.push(spoken.category);
  }
  if (spoken.material) {
    const type = findByName(catalog.materialTypes, spoken.material);
    const group = findByName(catalog.materialGroups, spoken.material);
    if (group) out.materialGroup = group.slug;
    else if (type) out.materialType = type.slug;
    else out.unmatched.push(spoken.material);
  }
  return out;
}
