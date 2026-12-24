/**
 * `video_types`: ordem por prioridade, ícone com fallback, códigos legados e gravação de `video_type_id`.
 */
import { describe, expect, it, vi } from 'vitest';
import { Video } from 'lucide-react';

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));

import {
  FALLBACK_VIDEO_TYPES,
  findVideoTypeId,
  iconForVideoType,
  mapVideoTypeRows,
  withLegacyCodes,
  type VideoTypeRow,
} from '../useVideoTypes';

const row = (over: Partial<VideoTypeRow>): VideoTypeRow => ({
  id: 'id-demo',
  code: 'demo',
  name: 'Demonstração',
  icon: 'play-circle',
  autoplay: false,
  muted: false,
  loop: false,
  controls: true,
  display_priority: 10,
  ...over,
});

describe('mapVideoTypeRows', () => {
  it('ordena por display_priority e preserva id/code/nome e parâmetros do player', () => {
    const r = mapVideoTypeRows([
      row({ id: 'b', code: 'overview', name: 'Visão Geral', display_priority: 20 }),
      row({ id: 'a', code: 'demo', display_priority: 10 }),
      row({ id: 'c', code: 'other', name: 'Outro', display_priority: null }),
    ]);
    expect(r.map((o) => o.value)).toEqual(['demo', 'overview', 'other']);
    expect(r[0]).toMatchObject({ id: 'a', label: 'Demonstração', controls: true, autoplay: false });
  });
});

describe('iconForVideoType', () => {
  it('ícone desconhecido ou nulo cai em Video', () => {
    expect(iconForVideoType('nao-existe')).toBe(Video);
    expect(iconForVideoType(null)).toBe(Video);
    expect(iconForVideoType('megaphone')).not.toBe(Video);
  });
});

describe('withLegacyCodes', () => {
  const options = mapVideoTypeRows([row({})]);

  it('acrescenta código legado mostrando o próprio código, sem duplicar', () => {
    const r = withLegacyCodes(options, ['product_video', 'promo', 'product_video', 'demo', null]);
    expect(r.map((o) => o.value)).toEqual(['demo', 'product_video', 'promo']);
    expect(r[1]).toMatchObject({ label: 'product_video', id: null });
  });

  it('sem código novo devolve a mesma lista', () => {
    expect(withLegacyCodes(options, ['demo', undefined])).toBe(options);
  });
});

describe('findVideoTypeId', () => {
  const options = withLegacyCodes(mapVideoTypeRows([row({ id: 'uuid-demo' })]), ['promo']);

  it('devolve o id do código da tabela', () => {
    expect(findVideoTypeId(options, 'demo')).toBe('uuid-demo');
  });

  it('código legado ou desconhecido não envia id', () => {
    expect(findVideoTypeId(options, 'promo')).toBeUndefined();
    expect(findVideoTypeId(options, 'xyz')).toBeUndefined();
  });
});

describe('FALLBACK_VIDEO_TYPES', () => {
  it('mantém a lista local antiga, sem id, incluindo demo (tipo padrão de upload)', () => {
    expect(FALLBACK_VIDEO_TYPES.some((o) => o.value === 'demo')).toBe(true);
    expect(FALLBACK_VIDEO_TYPES.every((o) => o.id === null)).toBe(true);
  });
});
