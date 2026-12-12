import { describe, expect, it, vi, beforeEach } from 'vitest';

const rpc = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => rpc(...args) },
}));

import { buildDuplicateKitPayload, duplicateCustomKit } from '@/lib/kit-library/duplicateCustomKit';
import type { CustomKitRow } from '@/hooks/kit-builder/useCustomKitPersistence';

const kit: CustomKitRow = {
  id: 'kit-1',
  user_id: 'user-1',
  name: 'Kit Executivo',
  status: 'ready',
  kit_type: 'montado',
  box_data: { color: 'kraft' },
  items_data: [{ productId: 'p1', quantity: 2 }],
  personalization_data: { items: {} },
  kit_quantity: 10,
  box_price: 12.5,
  items_price: 300,
  personalization_price: 430,
  total_price: 742.5,
  volume_usage_percent: 40,
  color: '#3B82F6',
  icon: 'Package',
  tag: 'executivo',
  description: 'Kit de boas-vindas',
  is_favorite: true,
  is_pinned: true,
  last_used_at: '2026-12-01T00:00:00Z',
  revision: 7,
  created_at: '2026-11-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
};

describe('duplicateCustomKit', () => {
  beforeEach(() => rpc.mockReset());

  it('monta a cópia sem identidade da origem (id, revisão, fixação, favorito)', () => {
    const payload = buildDuplicateKitPayload(kit);

    expect(payload.name).toBe('Kit Executivo (cópia)');
    expect(payload.status).toBe('draft');
    expect(payload.is_favorite).toBe(false);
    expect(payload).not.toHaveProperty('id');
    expect(payload).not.toHaveProperty('revision');
    expect(payload).not.toHaveProperty('is_pinned');
    expect(payload).not.toHaveProperty('user_id');
    expect(payload.items_data).toEqual(kit.items_data);
    expect(payload.personalization_price).toBe(430);
  });

  it('grava pelo caminho canônico: save_custom_kit_atomic sem p_kit_id (cria novo)', async () => {
    rpc.mockResolvedValue({ data: { id: 'kit-2', revision: 0 }, error: null });

    await expect(duplicateCustomKit(kit, 'req-1')).resolves.toBe('kit-2');

    expect(rpc).toHaveBeenCalledTimes(1);
    const [fn, args] = rpc.mock.calls[0];
    expect(fn).toBe('save_custom_kit_atomic');
    expect(args).toMatchObject({ p_request_id: 'req-1', p_kit_id: null, p_expected_revision: null });
    expect(args.p_payload.name).toBe('Kit Executivo (cópia)');
  });

  it('propaga a recusa do servidor em vez de gravar um kit inseguro', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'prices must be non-negative' } });

    await expect(duplicateCustomKit(kit, 'req-2')).rejects.toMatchObject({
      message: 'prices must be non-negative',
    });
  });

  it('não aceita resposta sem id do kit criado', async () => {
    rpc.mockResolvedValue({ data: { ok: true }, error: null });

    await expect(duplicateCustomKit(kit, 'req-3')).rejects.toThrow(/não retornou o kit duplicado/);
  });
});