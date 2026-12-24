import { describe, expect, it } from 'vitest';
import { boxSwapImpactItems, describeBoxSwapLoss } from '@/lib/kit-builder/box-swap';
import type { KitBox, KitItemPersonalization } from '@/lib/kit-builder/types';

const box = (id: string): KitBox => ({ id, name: id }) as KitBox;
const empty: KitItemPersonalization = { enabled: true };

describe('describeBoxSwapLoss (L355)', () => {
  it('não pede confirmação quando ainda não há embalagem escolhida', () => {
    expect(describeBoxSwapLoss(null, 'b2', empty)).toBeNull();
  });

  it('não pede confirmação ao reclicar a mesma embalagem', () => {
    expect(describeBoxSwapLoss(box('b1'), 'b1', { ...empty, techniqueId: 't1' })).toBeNull();
  });

  it('não pede confirmação quando a caixa não tem gravação configurada', () => {
    expect(describeBoxSwapLoss(box('b1'), 'b2', empty)).toBeNull();
  });

  it('descreve técnica e área perdidas ao trocar embalagem com gravação cotada', () => {
    const loss = describeBoxSwapLoss(box('b1'), 'b2', {
      enabled: true,
      techniqueId: 't1',
      techniqueName: 'Hot Stamping',
      positionCode: 'front',
      positionName: 'Lado A (Frente)',
      artworkUrl: 'https://cdn/arte.png',
    });

    expect(loss).toEqual({
      technique: 'Hot Stamping',
      area: 'Lado A (Frente)',
      keepsArtwork: true,
    });
  });

  it('usa a área legada (`position`) quando não há positionName', () => {
    const loss = describeBoxSwapLoss(box('b1'), 'b2', { ...empty, position: 'Frente' });

    expect(loss?.area).toBe('Frente');
    expect(loss?.keepsArtwork).toBe(false);
  });

  it('lista o que será descartado, incluindo a arte preservada', () => {
    const items = boxSwapImpactItems({
      technique: 'Laser',
      area: 'Lado B (Verso)',
      keepsArtwork: true,
    });

    expect(items).toHaveLength(4);
    expect(items[0]).toBe('Técnica: Laser');
    expect(items[1]).toBe('Área de aplicação: Lado B (Verso)');
    expect(items[3]).toBe('A arte enviada continua anexada');
  });

  it('cai em rótulos genéricos quando a técnica/área não têm nome', () => {
    const items = boxSwapImpactItems({ technique: null, area: null, keepsArtwork: false });

    expect(items).toHaveLength(3);
    expect(items[0]).toBe('Técnica de gravação escolhida');
    expect(items[1]).toBe('Área de aplicação escolhida');
  });
});
