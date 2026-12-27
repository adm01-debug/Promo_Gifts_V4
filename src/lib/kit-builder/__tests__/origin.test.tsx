import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { KitCard } from '@/components/kit-library/KitCard';
import { buildKitPersistencePayload } from '@/lib/kit-builder/persistence';
import { toSavedKitSnapshot } from '@/lib/kit-builder/snapshot/read-draft';
import { readKitOrigin } from '@/lib/kit-builder/origin';
import type { KitState } from '@/lib/kit-builder/types';

const kit: KitState = {
  name: 'Kit',
  kitType: 'montado',
  origin: 'ai',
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

describe('origem do kit', () => {
  it('é gravada no rascunho e volta ao reabrir', () => {
    const payload = buildKitPersistencePayload('u1', kit, 1);

    expect(readKitOrigin(payload.personalization_data)).toBe('ai');
    expect(toSavedKitSnapshot(payload)?.origin).toBe('ai');
  });

  it('kit antigo ou valor desconhecido não inventa origem', () => {
    expect(readKitOrigin({})).toBeUndefined();
    expect(readKitOrigin({ __draft: { origin: 'planilha' } })).toBeUndefined();
    expect(readKitOrigin(null)).toBeUndefined();
  });

  it('aparece no cartão da biblioteca', () => {
    render(
      <KitCard
        variant="mine"
        data={{
          id: 'k1',
          name: 'Kit',
          color: '#3B82F6',
          icon: 'Package',
          totalPrice: 10,
          itemsCount: 1,
          origin: 'template',
        }}
      />,
    );

    expect(screen.getByText('Origem: A partir de modelo')).toBeInTheDocument();
  });
});
