/**
 * Plano salvo que usa uma caixa fora da lista ativa pede para recalcular.
 */
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { computeItemsHash, planFreight } from '@/lib/freight';
import { CAIXAS_PADRAO, SETTINGS_PADRAO } from '@/lib/freight/__tests__/fixtures/boxes';
import { LINHA_CADERNETA } from '@/lib/freight/__tests__/fixtures/items';
import { CADERNETA } from '@/lib/freight/__tests__/fixtures/products';
import { CardHost, Providers, fromSimulado, reiniciarSimulacao } from './freightPlanCard.harness';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (tabela: string) => fromSimulado(tabela) },
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAdmin: false }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const PLANO = planFreight(
  [{ row: LINHA_CADERNETA, quantity: 4 }],
  CAIXAS_PADRAO,
  {
    mixMode: 'misturar',
    computedAt: '2026-11-10T12:00:00.000Z',
    itemsHash: computeItemsHash([{ productId: CADERNETA.id, quantity: 4 }]),
  },
  SETTINGS_PADRAO,
);

beforeEach(reiniciarSimulacao);

describe('FreightPlanCard — caixa desativada', () => {
  it('avisa que o plano salvo usa uma caixa que não está mais ativa', async () => {
    const volumes = PLANO.volumes.map((v) => ({
      ...v,
      box: { ...v.box, id: 'caixa-desativada' },
    }));
    render(
      <Providers>
        <CardHost
          initialItems={[{ product_id: CADERNETA.id, product_name: CADERNETA.name, quantity: 4 }]}
          initialShow={false}
          initialSavedPlan={{ ...PLANO, volumes }}
        />
      </Providers>,
    );

    expect(await screen.findByTestId('freight-plan-stale-banner')).toBeInTheDocument();
  });
});
