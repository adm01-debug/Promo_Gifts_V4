import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RuptureSparkline } from '../RuptureSparkline';

const rpc = vi.hoisted(() => vi.fn().mockResolvedValue({ data: [], error: null }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc } }));

describe('RuptureSparkline', () => {
  const Original = window.IntersectionObserver;
  afterEach(() => {
    window.IntersectionObserver = Original;
  });

  it('não consulta enquanto a linha está fora da tela', () => {
    window.IntersectionObserver = class {
      observe() {}
      disconnect() {}
    } as unknown as typeof IntersectionObserver;

    render(
      <QueryClientProvider client={new QueryClient()}>
        <RuptureSparkline variantId="v1" />
      </QueryClientProvider>,
    );

    expect(rpc).not.toHaveBeenCalled();
  });
});
