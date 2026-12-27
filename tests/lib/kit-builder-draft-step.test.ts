import { describe, expect, it } from 'vitest';
import { buildKitPersistencePayload } from '@/lib/kit-builder/persistence';
import { toSavedKitSnapshot } from '@/lib/kit-builder/snapshot/read-draft';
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

describe('etapa do montador no rascunho', () => {
  it('grava a etapa e a devolve ao reabrir', () => {
    const payload = buildKitPersistencePayload('u1', kit, 1, {
      flow: 'items-first',
      step: 'personalization',
    });
    const snapshot = toSavedKitSnapshot(payload);

    expect(snapshot?.flow).toBe('items-first');
    expect(snapshot?.step).toBe('personalization');
  });

  it('rascunho antigo, sem etapa, continua abrindo', () => {
    const payload = buildKitPersistencePayload('u1', kit, 1);
    const snapshot = toSavedKitSnapshot(payload);

    expect(snapshot).not.toBeNull();
    expect(snapshot?.step).toBeUndefined();
  });
});
