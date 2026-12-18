/**
 * `/dossie/:token` foi DESCARTADA — o Dossiê BI é exportação em PDF.
 *
 * Esta spec apontava para a edge `bi-share-dossier`, que não existe. O Dossiê
 * BI real é `ExportDossierButton` (`src/components/bi/`) → `useBIDossierExport`
 * → `dossierPdfGenerator`, montado em `BusinessIntelligencePage` para um
 * `clientId`. O produto decidiu entregar PDF, não link público — não há tabela
 * de token de dossiê no banco.
 *
 * Esta spec passa a guardar a invariante do que existe de fato.
 */
import { test, expect } from '../../fixtures/test-base';

test.describe('Dossiê BI (exportação PDF)', () => {
  test('a rota pública /dossie/:token não existe', async ({ page }) => {
    const response = await page.goto('/dossie/token-que-nao-existe-123');
    await expect(page.getByText(/dossi[êe]/i)).toHaveCount(0);
    expect(response?.status()).toBeLessThan(500);
  });

  test('@smoke a página de BI (/ferramentas/bi) exige login e não expõe dossiê a anônimo', async ({ page }) => {
    await page.goto('/ferramentas/bi');
    await expect(page).toHaveURL(/\/auth|\/login|\/unauthorized/i, { timeout: 15000 });
  });
});
