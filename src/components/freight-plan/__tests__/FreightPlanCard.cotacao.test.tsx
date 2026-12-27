/** Cotar com transportadora de dentro do orçamento e levar o preço para o campo de frete. */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CADERNETA } from '@/lib/freight/__tests__/fixtures/products';
import { FreightPlanCard } from '../FreightPlanCard';
import { fromSimulado, Providers, reiniciarSimulacao } from './freightPlanCard.harness';

const requestFreightQuote = vi.hoisted(() => vi.fn());
vi.mock('@/services/freightQuoteService', () => ({ requestFreightQuote }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (tabela: string) => fromSimulado(tabela) },
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAdmin: false }) }));

const RESPOSTA = {
  quote_id: 'q_1',
  computed_at: '2026-12-27T12:00:00.000Z',
  options: [
    {
      option_id: 'op1',
      carrier: 'Rodonaves',
      service: 'Rodoviário',
      price_brl: 87.5,
      transit_business_days: 3,
    },
  ],
};

function renderCard(onChooseFreight?: (price: number, label: string) => void) {
  return render(
    <Providers>
      <FreightPlanCard
        items={[{ product_id: CADERNETA.id, product_name: CADERNETA.name, quantity: 4 }]}
        mixMode="misturar"
        onMixModeChange={vi.fn()}
        showToClient={false}
        onShowToClientChange={vi.fn()}
        declaredValue={1234.5}
        onChooseFreight={onChooseFreight}
      />
    </Providers>,
  );
}

describe('FreightPlanCard: cotação dentro do orçamento', () => {
  beforeEach(() => {
    reiniciarSimulacao();
    requestFreightQuote.mockReset();
  });

  it('sugere origem e valor declarado, cota e leva o preço ao orçamento', async () => {
    requestFreightQuote.mockResolvedValue({ status: 'ok', response: RESPOSTA });
    const onChoose = vi.fn();
    const user = userEvent.setup();
    renderCard(onChoose);

    await user.click(await screen.findByRole('button', { name: 'Cotar com transportadora' }));
    expect(await screen.findByLabelText('CEP de origem')).toHaveValue('13015-000');
    expect(screen.getByLabelText('Valor declarado (R$)')).toHaveValue('1.234,50');

    await user.type(screen.getByLabelText('CEP de destino'), '01310100');
    await user.click(screen.getByRole('button', { name: 'Cotar frete' }));
    await user.click(
      await screen.findByRole('button', { name: 'Usar Rodonaves Rodoviário no orçamento' }),
    );
    expect(onChoose).toHaveBeenCalledWith(87.5, 'Rodonaves Rodoviário');
  });

  it('sem destino para o preço, não oferece a cotação', async () => {
    renderCard();
    expect(await screen.findByTestId('freight-plan-card')).toBeInTheDocument();
    expect(await screen.findByLabelText('Mostrar volumes ao cliente')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Cotar com transportadora' }),
    ).not.toBeInTheDocument();
  });
});
