import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type React from 'react';

let row: { is_closeout: boolean | null } | null = null;
let fail = false;
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: () =>
            Promise.resolve(fail ? { data: null, error: { message: 'sem grant' } } : { data: row, error: null }),
        }),
      }),
    }),
  },
}));

import { CloseoutBadge } from '../CloseoutBadge';

const wrap = (ui: React.ReactNode) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);

describe('CloseoutBadge (Medallion 4.3 item 5)', () => {
  it('mostra "Ponta de estoque" quando is_closeout = true', async () => {
    row = { is_closeout: true };
    fail = false;
    wrap(<CloseoutBadge productId="p1" />);
    await waitFor(() => expect(screen.getByTestId('pdp-closeout-badge')).toHaveTextContent('Ponta de estoque'));
  });

  it('não mostra nada quando false, nulo ou erro', async () => {
    for (const [r, f] of [[{ is_closeout: false }, false], [{ is_closeout: null }, false], [null, true]] as const) {
      row = r;
      fail = f;
      const { unmount } = wrap(<CloseoutBadge productId={`p-${String(f)}-${String(r?.is_closeout)}`} />);
      await new Promise((res) => {
        setTimeout(res, 20);
      });
      expect(screen.queryByTestId('pdp-closeout-badge')).toBeNull();
      unmount();
    }
  });
});
