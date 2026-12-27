/**
 * Telas que leem kits por fora da lista `custom-kits`: sem isto elas seguem com a
 * versão anterior depois de salvar um kit ou um modelo.
 */
import type { QueryClient } from '@tanstack/react-query';

const SAVED_KIT_VIEWS = [
  'kit-artwork-history',
  'kit-suggestions',
  'kit-template-source-kits',
  'recent-kits-widget',
] as const;

const TEMPLATE_VIEWS = [
  'admin-kit-items-heatmap',
  'admin-kit-templates',
  'admin-kit-templates-metrics',
  'similar-kits',
] as const;

function invalidate(queryClient: QueryClient, keys: readonly string[]) {
  for (const key of keys) queryClient.invalidateQueries({ queryKey: [key] });
}

export function invalidateSavedKitViews(queryClient: QueryClient) {
  invalidate(queryClient, SAVED_KIT_VIEWS);
}

export function invalidateTemplateViews(queryClient: QueryClient) {
  invalidate(queryClient, TEMPLATE_VIEWS);
}
