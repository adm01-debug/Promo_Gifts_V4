/**
 * Tipos de vídeo de produto vindos de `public.video_types` (12 tipos ativos), em vez da lista
 * fixa `VIDEO_TYPES` da galeria. A lista fixa não batia com a tabela e `product_videos.video_type_id`
 * (FK para ela) ficava nulo em 1.029 das 1.077 linhas. Leitura liberada a `authenticated` pela
 * policy `auth_read_video_types`.
 *
 * Códigos legados (`product_video`, `promo`) ainda existem em `product_videos.video_type` e não
 * estão na tabela: `withLegacyCode` os mantém visíveis (mostra o próprio código) até o dono
 * decidir o de-para — nada é regravado por aqui.
 */
import { useQuery } from '@tanstack/react-query';
import {
  BookOpen,
  Edit,
  Film,
  HelpCircle,
  List,
  Megaphone,
  Package,
  PlayCircle,
  RefreshCw,
  Rotate3d,
  Tv,
  Users,
  Video,
  type LucideIcon,
} from 'lucide-react';

import { VIDEO_TYPES } from '@/components/admin/products/video-gallery/types';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';

export interface VideoTypeOption {
  /** `video_types.code` — o que é gravado em `product_videos.video_type`. */
  value: string;
  /** `video_types.id` — gravado em `product_videos.video_type_id`; nulo para códigos sem linha. */
  id: string | null;
  label: string;
  icon: LucideIcon;
  color: string;
  autoplay?: boolean;
  muted?: boolean;
  loop?: boolean;
  controls?: boolean;
}

export interface VideoTypeRow {
  id: string;
  code: string;
  name: string;
  icon: string | null;
  autoplay: boolean | null;
  muted: boolean | null;
  loop: boolean | null;
  controls: boolean | null;
  display_priority: number | null;
}

/** `video_types.icon` é texto livre (nomes lucide em kebab-case): mapeia os usados, resto = Video. */
const ICONS: Record<string, LucideIcon> = {
  'play-circle': PlayCircle,
  'rotate-3d': Rotate3d,
  'refresh-cw': RefreshCw,
  tv: Tv,
  edit: Edit,
  list: List,
  package: Package,
  'book-open': BookOpen,
  'help-circle': HelpCircle,
  users: Users,
  megaphone: Megaphone,
  film: Film,
};

export function iconForVideoType(icon: string | null | undefined): LucideIcon {
  return (icon && ICONS[icon]) || Video;
}

/** Linhas da tabela → opções da UI, na ordem de `display_priority`. */
export function mapVideoTypeRows(rows: VideoTypeRow[]): VideoTypeOption[] {
  return [...rows]
    .sort((a, b) => (a.display_priority ?? 999) - (b.display_priority ?? 999))
    .map((r) => ({
      value: r.code,
      id: r.id,
      label: r.name,
      icon: iconForVideoType(r.icon),
      color: 'text-primary',
      autoplay: r.autoplay ?? undefined,
      muted: r.muted ?? undefined,
      loop: r.loop ?? undefined,
      controls: r.controls ?? undefined,
    }));
}

/** Lista local antiga, usada só se a tabela não carregar (erro ou vazia). */
export const FALLBACK_VIDEO_TYPES: VideoTypeOption[] = VIDEO_TYPES.map((t) => ({
  value: t.value,
  id: null,
  label: t.label,
  icon: t.icon,
  color: t.color,
}));

/** Garante que um código existente no vídeo (ex.: legado) continue aparecendo na lista. */
export function withLegacyCodes(
  options: VideoTypeOption[],
  codes: ReadonlyArray<string | null | undefined>,
): VideoTypeOption[] {
  const known = new Set(options.map((o) => o.value));
  const extra: VideoTypeOption[] = [];
  for (const code of codes) {
    if (!code || known.has(code)) continue;
    known.add(code);
    extra.push({ value: code, id: null, label: code, icon: Video, color: 'text-muted-foreground' });
  }
  return extra.length ? [...options, ...extra] : options;
}

/** `video_type_id` correspondente ao código, ou `undefined` (não envia a coluna). */
export function findVideoTypeId(options: VideoTypeOption[], code: string): string | undefined {
  return options.find((o) => o.value === code)?.id ?? undefined;
}

export async function fetchVideoTypes(): Promise<VideoTypeOption[]> {
  const { data, error } = await supabase
    .from('video_types')
    .select('id, code, name, icon, autoplay, muted, loop, controls, display_priority')
    .eq('is_active', true)
    .order('display_priority', { ascending: true });
  if (error) {
    logger.warn('[video-types] falha ao ler video_types; usando lista local:', error);
    throw error;
  }
  return mapVideoTypeRows((data ?? []) as VideoTypeRow[]);
}

export function useVideoTypes() {
  const query = useQuery<VideoTypeOption[]>({
    queryKey: ['video-types'],
    queryFn: fetchVideoTypes,
    staleTime: 60 * 60 * 1000,
  });
  const loaded = query.data && query.data.length > 0 ? query.data : null;
  return {
    videoTypes: loaded ?? FALLBACK_VIDEO_TYPES,
    isLoading: query.isLoading,
    isFallback: !loaded && !query.isLoading,
  };
}
