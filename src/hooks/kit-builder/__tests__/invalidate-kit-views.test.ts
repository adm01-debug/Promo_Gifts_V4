import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import {
  invalidateSavedKitViews,
  invalidateTemplateViews,
} from '@/hooks/kit-builder/invalidate-kit-views';

function seeded(keys: unknown[][]) {
  const client = new QueryClient();
  for (const key of keys) client.setQueryData(key, []);
  return client;
}
const stale = (client: QueryClient, key: unknown[]) => client.getQueryState(key)?.isInvalidated;

describe('invalidação das telas derivadas de kit', () => {
  it('salvar um kit marca o widget de recentes e as sugestões', () => {
    const recent = ['recent-kits-widget', 'u1'];
    const suggestions = ['kit-suggestions', 'p1'];
    const similar = ['similar-kits', 'sku', 3, 0.3, null];
    const client = seeded([recent, suggestions, similar]);

    invalidateSavedKitViews(client);

    expect(stale(client, recent)).toBe(true);
    expect(stale(client, suggestions)).toBe(true);
    expect(stale(client, similar)).toBe(false);
  });

  it('salvar um modelo marca os kits semelhantes', () => {
    const similar = ['similar-kits', 'sku', 3, 0.3, null];
    const client = seeded([similar]);

    invalidateTemplateViews(client);

    expect(stale(client, similar)).toBe(true);
  });
});
