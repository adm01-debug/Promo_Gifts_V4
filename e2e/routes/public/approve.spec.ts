/**
 * `/approve/:token` foi DESCARTADA — a rota viva é `/aprovacao/:token`.
 *
 * Esta spec apontava para a edge `quote-public-react`, que não existe. O
 * portal de aprovação real é `PublicQuoteApprovalPage` em `/aprovacao/:token`
 * (registrado em `src/routes/public-routes.tsx` e na matriz de rotas viva,
 * `route-matrix.ts:47`), alimentado por RPCs anon-safe
 * (`get_quote_public_by_token`, `sign_quote_public`, `submit_quote_response`)
 * — sem edge function.
 *
 * `/approve/:token` só existia em `route-matrix.public.ts:22`, arquivo órfão
 * (zero importadores). Ver `docs/agentes/resgates/2026-12-18-trabalho-nao-incorporado-autosave.md`.
 *
 * Em vez de apagar a spec, ela passa a guardar a invariante: a rota antiga
 * continua fora do ar e a nova não regride.
 */
import { test, expect } from '../../fixtures/test-base';

const INVALID_COPY = /não encontrad[ao]|inválid[ao]|expirad[ao]/i;

test.describe('/aprovacao/:token (portal de aprovação vivo)', () => {
  test('@smoke token inexistente mostra aviso em vez de quebrar', async ({ page }) => {
    await page.goto('/aprovacao/token-que-nao-existe-123');
    await expect(page.getByText(INVALID_COPY)).toBeVisible({ timeout: 15000 });
  });

  test('abre sem login (não redireciona para /auth)', async ({ page }) => {
    await page.goto('/aprovacao/token-que-nao-existe-123');
    await expect(page).not.toHaveURL(/\/auth/);
  });

  test('a rota descartada /approve/:token continua sem página', async ({ page }) => {
    const response = await page.goto('/approve/token-que-nao-existe-123');
    // A SPA devolve o shell (200) e cai no NotFound; o que importa é não haver
    // portal funcional ali — quem responder por ela de novo tem que vir com
    // decisão explícita, não por acidente.
    await expect(page.getByText(INVALID_COPY)).toHaveCount(0);
    expect(response?.status()).toBeLessThan(500);
  });
});
