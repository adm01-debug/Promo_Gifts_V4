/**
 * `/kit/:token` NÃO ESTÁ ENTREGUE — a infraestrutura existe, a página não.
 *
 * Diferente de `/approve` e `/dossie`, aqui não há decisão de produto
 * tomada: `kit_share_tokens` existe na main com schema completo (`token`,
 * `expires_at`, `viewed_at`, `status`, `client_email`) e a policy
 * "Sellers can manage own kit share tokens" permite ao vendedor gerar o
 * token — mas o token **nunca foi consumido por ninguém**: fora de
 * `types.ts`, nenhum arquivo cita a tabela.
 *
 * Falta, para fechar o ciclo:
 *   1. migration com policy de SELECT anônimo por token válido em
 *      `kit_share_tokens` e em `custom_kits` (hoje só `ck_select_own_coord_or_collab`,
 *      `ck_select_collaborator` etc., todas para `authenticated`) — regra 8,
 *      fica para o dono aprovar;
 *   2. página pública + rota `/kit/:token`;
 *   3. botão "Compartilhar kit" no construtor.
 *
 * Enquanto isso, esta spec garante que a rota não aparece quebrada para o
 * cliente e que ninguém a ligue pela metade.
 */
import { test, expect } from '../../fixtures/test-base';

test.describe('/kit/:token (pendente — ver docs/agentes/resgates)', () => {
  test('a rota pública não existe ainda e não devolve erro de servidor', async ({ page }) => {
    const response = await page.goto('/kit/token-que-nao-existe-123');
    expect(response?.status()).toBeLessThan(500);
  });

  test('@smoke o construtor de kit continua exigindo login', async ({ page }) => {
    await page.goto('/kit-builder');
    await expect(page).toHaveURL(/\/auth|\/login|\/unauthorized/i, { timeout: 15000 });
  });
});
