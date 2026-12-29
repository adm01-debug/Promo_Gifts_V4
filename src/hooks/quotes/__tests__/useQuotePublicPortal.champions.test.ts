import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: h.rpc } }));

import { signQuoteResponse } from '@/hooks/quotes/useQuotePublicPortal';

beforeEach(() => h.rpc.mockReset());

// Decisão do dono (13/12/2026): resposta por clique no portal não vale (RN-24).
describe('signQuoteResponse — aprovação só por e-mail corporativo', () => {
  it.each(['approved', 'rejected'] as const)(
    'recusa gravar %s e não chama sign_quote_response',
    async (response) => {
      await expect(signQuoteResponse({ token: 'tok', response })).rejects.toThrow(
        /Aprovação e pedido ficam no Promo Champions/,
      );
      expect(h.rpc).not.toHaveBeenCalled();
    },
  );
});
