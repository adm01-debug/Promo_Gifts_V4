import { describe, expect, it } from 'vitest';
import {
  getKitSnapshotLimitError,
  isKitSnapshotSupported,
  KIT_SNAPSHOT_MAX_ITEMS,
  KIT_SNAPSHOT_VERSION,
} from '@/lib/kit-builder/snapshot/format';
import { toSavedKitSnapshot } from '@/lib/kit-builder/snapshot/read-draft';
import { buildKitPersistencePayload } from '@/lib/kit-builder/persistence';
import type { KitState } from '@/lib/kit-builder/types';

const kit: KitState = {
  name: 'Kit',
  kitType: 'montado',
  box: null,
  items: [],
  personalization: { box: { enabled: false }, items: {} },
  totalItemsVolume: 0,
  availableVolume: 0,
  volumeUsagePercent: 0,
  totalWeight: 0,
  boxPrice: 0,
  itemsPrice: 0,
  personalizationPrice: 0,
  totalPrice: 0,
  isValid: false,
  validationErrors: [],
};

const legacyRow = {
  box_data: null,
  color: null,
  description: null,
  icon: null,
  is_favorite: false,
  items_data: [],
  kit_quantity: 2,
  kit_type: 'montado',
  name: 'Kit antigo',
  personalization_data: {},
  tag: null,
};

describe('formato versionado do kit', () => {
  it('registro antigo, sem versão, continua abrindo', () => {
    expect(toSavedKitSnapshot(legacyRow)).toMatchObject({ name: 'Kit antigo', kitQuantity: 2 });
  });

  it('salvar grava a versão do kit inteiro', () => {
    const payload = buildKitPersistencePayload('u1', kit, 1);

    expect(payload.personalization_data).toMatchObject({
      __snapshot: { version: KIT_SNAPSHOT_VERSION },
    });
    expect(toSavedKitSnapshot(payload)).not.toBeNull();
  });

  it('versão mais nova não abre nem é regravada', () => {
    const future = { __snapshot: { version: KIT_SNAPSHOT_VERSION + 1 } };
    expect(isKitSnapshotSupported(future)).toBe(false);
    expect(toSavedKitSnapshot({ ...legacyRow, personalization_data: future })).toBeNull();
    expect(() =>
      buildKitPersistencePayload(
        'u1',
        { ...kit, personalization: Object.assign({}, kit.personalization, future) },
        1,
      ),
    ).toThrow('versão mais nova');
  });

  it('limita linhas, profundidade e tamanho', () => {
    const base = { box: null, items: [], personalization: {} };
    expect(getKitSnapshotLimitError(base)).toBeNull();
    expect(
      getKitSnapshotLimitError({
        ...base,
        items: Array.from({ length: KIT_SNAPSHOT_MAX_ITEMS + 1 }, () => ({})),
      }),
    ).toMatch(/linhas de itens/);

    let deep: unknown = 'fim';
    for (let level = 0; level < 20; level += 1) deep = { deep };
    expect(getKitSnapshotLimitError({ ...base, personalization: deep })).toMatch(/estrutura/);
    expect(
      getKitSnapshotLimitError({ ...base, personalization: { texto: 'x'.repeat(300_000) } }),
    ).toMatch(/grande demais/);
  });
});
