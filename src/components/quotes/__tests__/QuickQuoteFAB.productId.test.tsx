import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import type * as ReactRouterDom from 'react-router-dom';
import { TooltipProvider } from '@/components/ui/tooltip';
import { QuickQuoteFAB } from '@/components/quotes/QuickQuoteFAB';

/**
 * O FAB é montado uma única vez, global (GlobalOverlay.tsx:44), e sem a prop
 * `productId`. As duas rotas de `handleAction` que montam `?productId=` nunca
 * rodavam: "Novo Orçamento" na página do produto abria o wizard sem o produto,
 * e o P0 `critical-audit-validation.spec.ts:140` (`toHaveURL(/productId=/)`)
 * falhava com `/orcamentos/novo` pelado. Estes testes trancam o produtor.
 */

const navigate = vi.fn();

vi.mock('react-router-dom', async () => {
  const atual = await vi.importActual<typeof ReactRouterDom>('react-router-dom');
  return { ...atual, useNavigate: () => navigate };
});

vi.mock('@/stores/oracleVoiceBridge', () => ({
  useOracleVoiceBridge: (seletor: (s: unknown) => unknown) =>
    seletor({ isOracleOpen: false, pendingMessage: null, closeOracle: vi.fn() }),
}));

function montarEm(rota: string) {
  return render(
    <TooltipProvider>
      <MemoryRouter initialEntries={[rota]}>
        <Routes>
          <Route path="/produto/:id" element={<QuickQuoteFAB />} />
          <Route path="/produtos" element={<QuickQuoteFAB />} />
        </Routes>
      </MemoryRouter>
    </TooltipProvider>,
  );
}

async function acionarNovoOrcamento() {
  const user = userEvent.setup();
  await user.click(screen.getByTestId('quick-quote-fab'));
  const acao = await screen.findByRole('button', { name: 'Novo Orçamento' });
  await user.click(acao);
}

describe('QuickQuoteFAB leva o produto corrente para o orçamento', () => {
  beforeEach(() => {
    navigate.mockClear();
  });

  it('na rota /produto/:id, "Novo Orçamento" abre o wizard com ?productId=', async () => {
    montarEm('/produto/abc-123');
    await acionarNovoOrcamento();
    await waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/orcamentos/novo?productId=abc-123');
    });
  });

  it('fora da página de produto, continua abrindo o wizard sem parâmetro', async () => {
    montarEm('/produtos');
    await acionarNovoOrcamento();
    await waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/orcamentos/novo');
    });
  });

  it('a prop explícita vence o id da rota', async () => {
    const user = userEvent.setup();
    render(
      <TooltipProvider>
        <MemoryRouter initialEntries={['/produto/da-rota']}>
          <Routes>
            <Route path="/produto/:id" element={<QuickQuoteFAB productId="da-prop" />} />
          </Routes>
        </MemoryRouter>
      </TooltipProvider>,
    );
    await user.click(screen.getByTestId('quick-quote-fab'));
    await user.click(await screen.findByRole('button', { name: 'Novo Orçamento' }));
    await waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/orcamentos/novo?productId=da-prop');
    });
  });
});
