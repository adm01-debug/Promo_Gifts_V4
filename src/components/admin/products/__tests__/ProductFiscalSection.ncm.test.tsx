import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const hoisted = vi.hoisted(() => ({ rpc: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: hoisted.rpc },
}));
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));
// useDebounce sem atraso: o teste não depende de timers.
vi.mock('@/hooks/common/useDebounce', () => ({ useDebounce: <T,>(v: T) => v }));

import { ProductFiscalSection } from '../sections/ProductFiscalSection';
import { normalizeNcmInput } from '@/hooks/products/useNcmDescription';
import { TooltipProvider } from '@/components/ui/tooltip';

function renderizar(ncm: string | undefined) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const props = {
    register: () => ({ name: 'x', onChange: vi.fn(), onBlur: vi.fn(), ref: vi.fn() }),
    setValue: vi.fn(),
    watch: (campo: string) => (campo === 'ncm_code' ? ncm : undefined),
    errors: {},
    numericProps: () => ({ type: 'number' }),
  };
  return render(
    <QueryClientProvider client={client}>
      <TooltipProvider>
        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
        <ProductFiscalSection {...(props as any)} />
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

describe('NCM: descrição oficial na seção Fiscal', () => {
  beforeEach(() => hoisted.rpc.mockReset());

  it('normaliza para 8 dígitos ou nulo', () => {
    expect(normalizeNcmInput('9608.10.00')).toBe('96081000');
    expect(normalizeNcmInput('96081')).toBeNull();
    expect(normalizeNcmInput(undefined)).toBeNull();
  });

  it('não consulta com menos de 8 dígitos', () => {
    renderizar('9608');
    expect(hoisted.rpc).not.toHaveBeenCalled();
    expect(screen.queryByTestId('ncm-description')).toBeNull();
    expect(screen.queryByTestId('ncm-not-found')).toBeNull();
  });

  it('mostra a descrição quando o NCM existe', async () => {
    hoisted.rpc.mockResolvedValue({ data: 'Canetas esferográficas', error: null });
    renderizar('96081000');
    expect((await screen.findByTestId('ncm-description')).textContent).toBe(
      'Canetas esferográficas',
    );
    expect(hoisted.rpc).toHaveBeenCalledWith('fn_get_ncm_description', {
      p_ncm_code: '96081000',
    });
  });

  it('avisa (sem bloquear) quando o NCM não está na tabela oficial', async () => {
    hoisted.rpc.mockResolvedValue({ data: null, error: null });
    renderizar('11111111');
    expect(await screen.findByTestId('ncm-not-found')).toBeTruthy();
  });

  it('ignora silenciosamente erro da RPC', async () => {
    hoisted.rpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
    renderizar('96081000');
    await waitFor(() => expect(hoisted.rpc).toHaveBeenCalled());
    expect(screen.queryByTestId('ncm-description')).toBeNull();
    expect(screen.queryByTestId('ncm-not-found')).toBeNull();
  });
});
