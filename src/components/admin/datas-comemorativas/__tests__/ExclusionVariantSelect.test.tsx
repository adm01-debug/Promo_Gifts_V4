import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ExclusionVariantSelect } from '../ExclusionVariantSelect';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => {
      const b = {
        select: () => b,
        eq: () => b,
        order: async () => ({
          data: [{ id: 'v1', color_name: 'Rosa', size_code: null, sku: 'X-RS' }],
          error: null,
        }),
      };
      return b;
    },
  },
}));

describe('ExclusionVariantSelect', () => {
  it('permite excluir só uma cor', async () => {
    const onChange = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ExclusionVariantSelect productId="p1" value="" onChange={onChange} />
      </QueryClientProvider>,
    );

    await screen.findByRole('option', { name: 'Rosa' });
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'v1' } });

    expect(onChange).toHaveBeenCalledWith('v1');
  });
});
