/**
 * E267 — a validade da proposta é parâmetro editável em tela, vale sem nova publicação e
 * chega ao Coordenador Comercial.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';

const banco = vi.hoisted(() => ({
  linha: {} as Record<string, unknown>,
  erro: null as { message: string } | null,
  gravado: [] as Record<string, unknown>[],
  auth: { roles: ['coordenador'] as string[], rolesLoaded: true, canManage: false },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        single: () => Promise.resolve({ data: banco.erro ? null : banco.linha, error: banco.erro }),
      }),
      update: (valores: Record<string, unknown>) => {
        banco.gravado.push(valores);
        banco.linha = { ...banco.linha, ...valores };
        return { eq: () => ({ select: () => Promise.resolve({ data: [{}], error: null }) }) };
      },
    }),
  },
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => banco.auth }));

import { CommercialRulesCard } from '@/components/admin/CommercialRulesCard';
import { fetchQuoteValidityDays, useQuoteValidityDays } from '@/hooks/quotes/useCommercialRules';
import {
  syncValidityDaysFromDate,
  useQuoteValidUntil,
  validityOptions,
} from '@/hooks/quotes/useQuoteBuilderState.validity';
import { renewQuoteValidUntil } from '@/lib/quotes/validity';
import CommercialRulesPage from '@/pages/quotes/CommercialRulesPage';

function envolver(children: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}
const provider = ({ children }: { children: ReactNode }) => envolver(children);
const campo = () => screen.findByLabelText('Validade da proposta (dias)');
const botao = () => screen.getByRole('button', { name: /Atualizar regras/ });

beforeEach(() => {
  banco.linha = {
    default_discount_percent: 10,
    min_order_value: 3500,
    min_order_mode: 'avisar',
    validity_days: 7,
  };
  banco.erro = null;
  banco.gravado = [];
  banco.auth = { roles: ['coordenador'], rolesLoaded: true, canManage: false };
});

describe('cartão das regras: validade', () => {
  it('lê o valor do banco e grava o novo', async () => {
    render(envolver(<CommercialRulesCard />));
    const input = await campo();
    await waitFor(() => expect(input).toHaveValue(7));
    fireEvent.change(input, { target: { value: '15' } });
    fireEvent.click(botao());
    await waitFor(() => expect(banco.gravado).toHaveLength(1));
    expect(banco.gravado[0]).toMatchObject({ validity_days: 15, min_order_value: 3500 });
  });

  it.each(['', '0', '91', '7.5'])('não salva %j', async (valor) => {
    render(envolver(<CommercialRulesCard />));
    const input = await campo();
    await waitFor(() => expect(input).toHaveValue(7));
    fireEvent.change(input, { target: { value: valor } });
    expect(botao()).toBeDisabled();
  });

  it('antes de a coluna existir esconde o campo e grava o resto sem ela', async () => {
    delete banco.linha.validity_days;
    render(envolver(<CommercialRulesCard />));
    const minimo = await screen.findByLabelText('Pedido mínimo (R$)');
    await waitFor(() => expect(minimo).toHaveValue(3500));
    expect(screen.queryByLabelText('Validade da proposta (dias)')).toBeNull();
    fireEvent.change(minimo, { target: { value: '4000' } });
    fireEvent.click(botao());
    await waitFor(() => expect(banco.gravado).toHaveLength(1));
    expect(banco.gravado[0]).not.toHaveProperty('validity_days');
  });
});

describe('o vendedor segue o parâmetro, sem nova publicação', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2027, 0, 4, 10, 0, 0));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('lê 15 dias do banco e cai para 7 quando a leitura falha', async () => {
    banco.linha.validity_days = 15;
    const { result } = renderHook(() => useQuoteValidityDays(), { wrapper: provider });
    await waitFor(() => expect(result.current).toBe(15));
    await expect(fetchQuoteValidityDays()).resolves.toBe(15);
    banco.erro = { message: 'sem rede' };
    await expect(fetchQuoteValidityDays()).resolves.toBe(7);
  });

  it('10 dias passa com 15; o teto que chega depois vale sem perder a escolha', () => {
    const { result, rerender } = renderHook(({ dias }) => useQuoteValidUntil(dias), {
      initialProps: { dias: 7 },
    });
    expect(result.current[0]).toBe('2027-01-11');
    rerender({ dias: 15 });
    expect(result.current[0]).toBe('2027-01-19');
    act(() => result.current[1]('2027-01-14'));
    expect(result.current[0]).toBe('2027-01-14');
    rerender({ dias: 5 });
    expect(result.current[0]).toBe('2027-01-09');
    rerender({ dias: 15 });
    expect(result.current[0]).toBe('2027-01-14');
  });

  it('atalhos e cópia respeitam o teto vigente', () => {
    expect(validityOptions(15)).toEqual([1, 3, 7, 15]);
    expect(validityOptions(5)).toEqual([1, 3, 5]);
    expect(syncValidityDaysFromDate('2027-01-19', 15)).toBe('15');
    expect(renewQuoteValidUntil(null, new Date(), 15)).toBe('2027-01-19');
    expect(renewQuoteValidUntil('2027-01-30', new Date(), 5)).toBe('2027-01-09');
  });
});

describe('tela do Coordenador Comercial', () => {
  const abrir = () =>
    render(
      envolver(
        <HelmetProvider>
          <MemoryRouter initialEntries={['/regras-orcamento']}>
            <Routes>
              <Route path="/regras-orcamento" element={<CommercialRulesPage />} />
              <Route path="/" element={<p>início</p>} />
              <Route path="/admin/limites-desconto" element={<p>tela do gestor</p>} />
            </Routes>
          </MemoryRouter>
        </HelmetProvider>,
      ),
    );

  it('coordenador vê o cartão', async () => {
    abrir();
    expect(await campo()).toBeInTheDocument();
  });

  it('vendedor é mandado para o início', () => {
    banco.auth.roles = ['vendedor'];
    abrir();
    expect(screen.getByText('início')).toBeInTheDocument();
  });

  it('gestor segue para a tela dele, com o segundo fator de lá', () => {
    banco.auth = { roles: ['admin'], rolesLoaded: true, canManage: true };
    abrir();
    expect(screen.getByText('tela do gestor')).toBeInTheDocument();
  });
});
