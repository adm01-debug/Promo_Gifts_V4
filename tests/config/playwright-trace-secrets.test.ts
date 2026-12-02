import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

// @playwright/test dispara detecção de navegador no primeiro import, o que pode
// passar de 90s num runner frio. Mock igual ao de playwright-config-smoke.test.ts.
vi.mock('@playwright/test', () => ({
  defineConfig: (config: unknown) => config,
  devices: {
    'Desktop Chrome': {},
    'Desktop Firefox': {},
    'Desktop Safari': {},
    'Pixel 5': {},
    'iPhone 12': {},
  },
}));

/**
 * P0 #11 (auditoria 2026-11-28) — trace/video do Playwright não podem carregar a
 * senha do usuário E2E para artefato público.
 *
 * `e2e/helpers/auth.ts` faz `passLoc.fill(creds.password)`; o trace do Playwright
 * guarda o valor do `fill` nos parâmetros da ação. 156 arquivos de spec chamam
 * `loginAs`, 29 workflows sobem `playwright-report/` como artefato e o
 * repositório é público — com trace ligado no CI, a senha sai de graça no
 * artefato de qualquer run que falhe.
 *
 * `screenshot` continua ligado de propósito: `type="password"` é renderizado
 * mascarado pelo navegador.
 */
describe('Playwright: trace/video não vazam segredo em artefato de CI', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.CI;
    delete process.env.E2E_BASE_URL;
    delete process.env.E2E_FORCE_START_SERVER;
    delete process.env.E2E_REUSE_EXISTING_SERVER;
    delete process.env.E2E_SERVER_MODE;
    vi.resetModules();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.resetModules();
  });

  it('desliga trace e video quando CI=true', async () => {
    process.env.CI = 'true';
    const config = (await import('../../playwright.config')).default;

    expect(config.use?.trace).toBe('off');
    expect(config.use?.video).toBe('off');
  });

  it('mantém trace e video retain-on-failure fora do CI', async () => {
    const config = (await import('../../playwright.config')).default;

    expect(config.use?.trace).toBe('retain-on-failure');
    expect(config.use?.video).toBe('retain-on-failure');
  });

  it('mantém screenshot only-on-failure nos dois modos (campo de senha é mascarado pelo navegador)', async () => {
    const local = (await import('../../playwright.config')).default;
    expect(local.use?.screenshot).toBe('only-on-failure');

    vi.resetModules();
    process.env.CI = 'true';
    const ci = (await import('../../playwright.config')).default;
    expect(ci.use?.screenshot).toBe('only-on-failure');
  });

  it('nenhum projeto religa trace ou video por conta própria', async () => {
    process.env.CI = 'true';
    const config = (await import('../../playwright.config')).default;

    for (const project of config.projects ?? []) {
      const use = (project as { use?: { trace?: unknown; video?: unknown } }).use;
      if (use && 'trace' in use) expect(use.trace, `projeto ${project.name}`).toBe('off');
      if (use && 'video' in use) expect(use.video, `projeto ${project.name}`).toBe('off');
    }
  });

  it('não existe interruptor de ambiente que religue trace no CI', () => {
    // Um `E2E_TRACE=1` reintroduziria o vazamento num workflow_dispatch. Enquanto
    // o repositório for público, trace de CI e senha real de login não coexistem.
    const source = readFileSync(
      path.resolve(import.meta.dirname, '../../playwright.config.ts'),
      'utf8',
    );
    const traceLine = source
      .split('\n')
      .find((line) => /^\s*trace:/.test(line));

    expect(traceLine, 'linha `trace:` não encontrada em playwright.config.ts').toBeDefined();
    expect(traceLine).toContain("process.env.CI ? 'off'");
    // Só `process.env.CI` decide — nenhuma outra variável aparece na expressão.
    expect(traceLine?.match(/process\.env\.\w+/g)).toEqual(['process.env.CI']);
  });
});
