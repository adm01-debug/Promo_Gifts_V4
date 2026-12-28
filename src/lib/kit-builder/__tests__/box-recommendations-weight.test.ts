/**
 * O ranking de caixas recomendadas ignorava o peso do kit: uma caixa barata e
 * bem ocupada podia aparecer antes de outra que de fato suporta a composição.
 * `docs/pendencias/_p1-revalidado-2026-12-02.md:355-362`.
 *
 * Cada caso usa preço decrescente na direção contrária ao esperado, para que o
 * resultado só possa vir do peso — se o critério for removido, o teste falha.
 */
import { describe, expect, it } from 'vitest';

import { rankBoxesForItems } from '@/lib/kit-builder/box-recommendations';
import { transformToKitBox } from '@/hooks/kit-builder/useKitBuilderTransformers';
import type { ExternalProductForKit, KitItem } from '@/lib/kit-builder';

type BoxOverrides = Partial<ExternalProductForKit> & { maxKg?: number | null };

// O catálogo ainda não informa carga útil: o limite é injetado aqui para exercitar o ranking.
function box(id: string, { maxKg = 5, ...overrides }: BoxOverrides = {}) {
  const base = transformToKitBox({
    id,
    name: `Caixa ${id}`,
    sku: `CAIXA-${id}`,
    sale_price: 10,
    image_url: null,
    primary_image_url: null,
    internal_width_cm: 30,
    internal_height_cm: 20,
    internal_length_cm: 40,
    product_type: 'packaging',
    ...overrides,
  })!;
  return { ...base, maxWeight: maxKg === null ? undefined : maxKg * 1000 };
}

function item(weightGrams: number, quantity = 1): KitItem {
  return {
    id: `p-${weightGrams}`,
    name: 'Caneca',
    sku: 'SKU',
    imageUrl: null,
    price: 10,
    width: 8,
    height: 8,
    depth: 8,
    volume: 512,
    quantity,
    weight: weightGrams,
  } as KitItem;
}

describe('rankBoxesForItems — peso da composição', () => {
  it('põe a caixa que suporta o peso antes da que estouraria, mesmo sendo mais cara', () => {
    const barataQueEstoura = box('barata', { sale_price: 10, maxKg: 1 });
    const caraQueSuporta = box('cara', { sale_price: 99, maxKg: 20 });

    const ranked = rankBoxesForItems([barataQueEstoura, caraQueSuporta], [item(5000, 2)]);

    expect(ranked.map((r) => r.box.id)).toEqual(['cara', 'barata']);
  });

  it('considera a quantidade da linha ao somar o peso', () => {
    const limiteApertado = box('apertado', { sale_price: 10, maxKg: 8 });
    const limiteFolgado = box('folgado', { sale_price: 99, maxKg: 30 });

    const ranked = rankBoxesForItems([limiteApertado, limiteFolgado], [item(5000, 3)]);

    expect(ranked[0].box.id).toBe('folgado');
  });

  it('não penaliza caixa sem limite cadastrado — dado ausente não é dado ruim', () => {
    const estoura = box('estoura', { sale_price: 10, maxKg: 1 });
    const semLimite = box('sem-limite', { sale_price: 99, maxKg: null });
    const suficiente = box('suficiente', { sale_price: 1, maxKg: 20 });

    const ranked = rankBoxesForItems([estoura, semLimite, suficiente], [item(5000)]);

    expect(ranked[0].box.id).toBe('suficiente');
    expect(ranked[1].box.id).toBe('sem-limite');
    expect(ranked[2].box.id).toBe('estoura');
  });

  it('mantém o status como critério principal: incompatível continua por último', () => {
    const pequena = box('pequena', {
      internal_width_cm: 5,
      internal_height_cm: 5,
      internal_length_cm: 5,
      maxKg: 50,
    });
    const grande = box('grande', { maxKg: 1 });

    const ranked = rankBoxesForItems([pequena, grande], [item(20000)]);

    expect(ranked[0].box.id).toBe('grande');
    expect(ranked[1].status).toBe('incompatible');
  });

  it('sem peso cadastrado nos itens, volta a desempatar pelo preço', () => {
    const barata = box('barata', { sale_price: 10, maxKg: 1 });
    const cara = box('cara', { sale_price: 99, maxKg: 20 });

    const semPeso = { ...item(0), weight: undefined } as KitItem;
    const ranked = rankBoxesForItems([cara, barata], [semPeso]);

    expect(ranked.map((r) => r.box.id)).toEqual(['barata', 'cara']);
  });
});