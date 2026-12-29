/**
 * Kit Templates Hook
 * Lista templates curados pelo sistema (kit_templates) e clona para custom_kits.
 */
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { sanitizeError } from '@/lib/security/sanitize-error';
import type { Json } from '@/integrations/supabase/types';
import { calculateTotalKitPrice } from '@/lib/kit-builder/price-calculator';
import { readKitTemplateOrder, sortByTemplateOrder } from '@/lib/kit-builder/template-showcase';
import type { KitBox, KitItem, KitPersonalization } from '@/lib/kit-builder/types';
import {
  isKitSnapshotSupported,
  KIT_SNAPSHOT_UNSUPPORTED_MESSAGE,
  KitSnapshotError,
  kitSnapshotRefusal,
} from '@/lib/kit-builder/snapshot/format';
import type { CustomKitRow } from './useCustomKitPersistence';

export interface KitTemplateRow {
  id: string;
  name: string;
  description: string | null;
  category: string;
  color: string;
  icon: string;
  tag: string | null;
  cover_image_url: string | null;
  box_data: Record<string, unknown> | null;
  items_data: Record<string, unknown>[];
  personalization_data: Record<string, unknown>;
  total_price: number;
  volume_usage_percent: number;
  usage_count: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

const QUERY_KEY = ['kit-templates'] as const;

// Narrowing de colunas jsonb do template (sem asserção de tipo).
function isJsonObject<T>(value: unknown): value is T {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function isJsonArray<T>(value: unknown): value is T[] {
  return Array.isArray(value);
}

export function useKitTemplates() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const {
    data: templates = [],
    isLoading,
    error: templatesError,
    refetch: refetchTemplates,
  } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('kit_templates')
        .select('*')
        .eq('is_active', true)
        .order('usage_count', { ascending: false });
      if (error) throw error;
      const rows = (data || []) as unknown as KitTemplateRow[];
      // Destaque sem caixa nem item ainda está sendo montado: não vai para a vitrine.
      const ready = rows.filter((row) => row.box_data || row.items_data?.length);
      return sortByTemplateOrder(ready, await readKitTemplateOrder());
    },
    staleTime: 60_000,
  });

  const cloneMutation = useMutation({
    mutationFn: async (template: KitTemplateRow) => {
      if (!user?.id) throw new Error('Usuário não autenticado');
      if (!isKitSnapshotSupported(template.personalization_data)) {
        throw new KitSnapshotError(KIT_SNAPSHOT_UNSUPPORTED_MESSAGE);
      }

      const templatePersonalization = isJsonObject<Partial<KitPersonalization>>(
        template.personalization_data,
      )
        ? template.personalization_data
        : null;
      const price = calculateTotalKitPrice(
        isJsonObject<KitBox>(template.box_data) ? template.box_data : null,
        isJsonArray<KitItem>(template.items_data) ? template.items_data : [],
        {
          box: templatePersonalization?.box ?? { enabled: false },
          items: templatePersonalization?.items ?? {},
        },
        1,
      );

      const { data, error } = await supabase
        .from('custom_kits')
        .insert({
          user_id: user.id,
          name: `${template.name} (cópia)`,
          status: 'draft',
          kit_type: 'montado',
          box_data: template.box_data
            ? (structuredClone(template.box_data) as unknown as Json)
            : null,
          items_data: structuredClone(template.items_data) as unknown as Json,
          personalization_data: {
            ...(templatePersonalization ?? {}),
            __draft: { version: 1, origin: 'template' },
          } as unknown as Json,
          kit_quantity: 1,
          box_price: price.boxPrice,
          items_price: price.itemsPrice,
          personalization_price: price.personalizationPrice,
          total_price: price.total,
          volume_usage_percent: template.volume_usage_percent,
          color: template.color,
          icon: template.icon,
          tag: template.tag,
          description: template.description,
        })
        .select()
        .single();
      if (error || !data) throw error ?? new Error('Failed to clone template');

      // Increment usage_count (best-effort)
      try {
        await (
          supabase as unknown as {
            rpc: (name: string, args: Record<string, unknown>) => Promise<unknown>;
          }
        ).rpc('increment_kit_template_usage', { _template_id: template.id });
      } catch {
        /* best-effort */
      }

      return data;
    },
    onSuccess: (created) => {
      const seed = (current: CustomKitRow[] | undefined) => {
        const withoutDuplicate = (current ?? []).filter((kit) => kit.id !== created.id);
        return [created as unknown as CustomKitRow, ...withoutDuplicate];
      };
      // Navigation happens immediately after mutateAsync resolves. Seed only
      // this user's cache; a global key could expose the kit to another login.
      queryClient.setQueryData<CustomKitRow[]>(['custom-kits', user?.id], seed);
      queryClient.invalidateQueries({ queryKey: ['custom-kits', user?.id] });
      toast.success('Template clonado para os seus kits!');
    },
    onError: (err: Error) =>
      toast.error('Erro ao clonar', {
        description: kitSnapshotRefusal(err) ?? sanitizeError(err),
      }),
  });

  return {
    templates,
    isLoading,
    templatesError: templatesError instanceof Error ? templatesError.message : null,
    refetchTemplates,
    cloneTemplate: cloneMutation.mutateAsync,
    isCloning: cloneMutation.isPending,
  };
}
