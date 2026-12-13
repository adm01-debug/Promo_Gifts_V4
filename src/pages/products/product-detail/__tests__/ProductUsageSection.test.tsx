import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

let row: { modo_de_uso: string | null; warranty_months: number | null } | null = null;
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: row, error: null }) }) }),
    }),
  },
}));

import { ProductUsageSection, toUsageInfo } from '../ProductUsageSection';

const wrap = (id: string) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ProductUsageSection productId={id} />
    </QueryClientProvider>,
  );

describe('ProductUsageSection (Medallion 4.3 item 7)', () => {
  it('toUsageInfo ignora texto vazio e garantia 0', () => {
    expect(toUsageInfo({ modo_de_uso: '  ', warranty_months: 0 })).toEqual({ usage: null, warrantyMonths: null });
    expect(toUsageInfo(null)).toEqual({ usage: null, warrantyMonths: null });
    expect(toUsageInfo({ modo_de_uso: ' Lavar à mão ', warranty_months: 12 })).toEqual({ usage: 'Lavar à mão', warrantyMonths: 12 });
  });

  it('mostra o modo de uso quando existe', async () => {
    row = { modo_de_uso: 'Lavar à mão', warranty_months: null };
    wrap('p1');
    await waitFor(() => expect(screen.getByTestId('product-usage')).toHaveTextContent('Lavar à mão'));
    expect(screen.queryByTestId('product-warranty')).toBeNull();
  });
});
