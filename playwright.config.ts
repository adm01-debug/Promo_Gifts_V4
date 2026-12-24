import { defineConfig, devices } from '@playwright/test';
import path from 'path';

const externalBaseUrl = process.env.E2E_BASE_URL?.trim();
const isLocalBaseUrl =
  !externalBaseUrl || /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::|\/|$)/i.test(externalBaseUrl);
const forceStartServer = process.env.E2E_FORCE_START_SERVER === '1';
const useProductionPreview = process.env.E2E_SERVER_MODE === 'preview';
const reuseExistingServer =
  !forceStartServer && (process.env.CI === 'true' || process.env.E2E_REUSE_EXISTING_SERVER === '1');
const localBaseUrl = externalBaseUrl || 'http://localhost:8080';
const localServerPort = forceStartServer && isLocalBaseUrl ? new URL(localBaseUrl).port : '';
const localServerCommand =
  forceStartServer && localServerPort
    ? useProductionPreview
      ? `npm run build && npm run preview -- --host 127.0.0.1 --port ${localServerPort} --strictPort`
      : `npm run dev -- --port ${localServerPort} --strictPort`
    : 'npm run dev';

/**
 * Playwright Configuration
 * Suporta múltiplos fluxos: público, autenticado e mobile.
 */
export default defineConfig({
  testDir: './e2e',
  // E2E specs import application modules that use the canonical `@/` alias.
  // Pin one config for the whole dependency graph so Playwright does not fall
  // back to the root tsconfig (which intentionally only covers vite.config.ts).
  tsconfig: './e2e/tsconfig.json',
  // Apenas specs Playwright. Sem isto, o testMatch padrão também casa arquivos
  // *.test.ts — e o Vitest e2e/scripts/__tests__/generate-fixtures.test.ts
  // importa `vitest`, cujo `expect` colide com o do Playwright no mesmo processo
  // ("Cannot redefine property: Symbol($$jest-matchers-object)"), derrubando a
  // coleta de TODA a suíte de forma intermitente. Projetos com testMatch próprio
  // (setup, chromium-smoke) continuam com o seu.
  testMatch: '**/*.spec.ts',
  timeout: 120 * 1000,
  expect: {
    timeout: 15 * 1000,
  },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // E21: CI usa 2 workers (mede flakiness em 3 runs nightly; specs que precisam
  // serialização — chromium-smoke — definem workers:1 no projeto). Localmente
  // Playwright determina o número ideal de workers automaticamente.
  workers: process.env.CI ? 2 : undefined,
  // E43: no CI, never auto-create a missing baseline (prevents flaky green on first missing snapshot)
  updateSnapshots: process.env.CI ? 'none' : 'missing',
  reporter: [
    ['html', { open: 'never' }],
    ['list'],
    ['github'],
    ['json', { outputFile: 'playwright-report/results.json' }],
    // Último da lista de propósito. `onExit()` já roda depois de todos os
    // reporters gravarem, mas deixá-lo por último garante a ordem mesmo se uma
    // versão futura passar a respeitar a ordem do array. Desligar o trace não
    // basta: o anexo de contexto de erro do matcher leva a senha para o
    // relatório. Medição e mecanismo em e2e/reporters/redact-secrets.ts.
    ['./e2e/reporters/redact-secrets.ts'],
  ],
  use: {
    baseURL: externalBaseUrl || 'http://localhost:8080',
    // P0 #11 (auditoria 2026-11-28) — trace e video DESLIGADOS no CI.
    //
    // `e2e/helpers/auth.ts` faz `passLoc.fill(creds.password)` e o trace do
    // Playwright guarda o valor do `fill` nos parâmetros da ação. 156 arquivos de
    // spec chamam `loginAs`, 29 workflows sobem `playwright-report/` como
    // artefato e este repositório é PÚBLICO: qualquer pessoa baixava o artefato
    // de um run que falhou e lia a senha do usuário E2E em texto claro.
    //
    // `screenshot` fica: o navegador renderiza `type="password"` mascarado, então
    // a captura não carrega o segredo.
    //
    // Para depurar uma falha de E2E: rode a spec localmente (fora do CI o trace
    // continua `retain-on-failure`, com o mesmo `--trace on` de sempre). NÃO
    // existe variável de ambiente para religar o trace no CI de propósito — um
    // interruptor desses reintroduziria o vazamento em um `workflow_dispatch`.
    // Enquanto o repositório for público, trace de CI e senha real de login não
    // podem coexistir.
    //
    // Guardado por `tests/config/playwright-trace-secrets.test.ts`.
    trace: process.env.CI ? 'off' : 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: process.env.CI ? 'off' : 'retain-on-failure',
    headless: true,
  },

  projects: [
    // 1. Setup - gera storageState.json
    {
      name: 'setup',
      testMatch: /auth\.setup\.ts/,
    },

    // 2. Projetos Públicos (sem storageState)
    {
      name: 'chromium-public',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 720 },
      },
      testIgnore: [/auth\.setup\.ts/],
    },
    {
      name: 'firefox-public',
      use: {
        ...devices['Desktop Firefox'],
        viewport: { width: 1280, height: 720 },
      },
      testIgnore: [/auth\.setup\.ts/],
    },
    {
      name: 'webkit-public',
      use: {
        ...devices['Desktop Safari'],
        viewport: { width: 1280, height: 720 },
      },
      testIgnore: [/auth\.setup\.ts/],
    },

    // 3. Projetos Autenticados (reaproveita login do setup)
    {
      name: 'chromium-authed',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 720 },
        storageState: path.resolve('e2e/.auth/storageState.json'),
      },
      dependencies: ['setup'],
      testIgnore: [/auth\.setup\.ts/],
    },

    {
      name: 'firefox-authed',
      use: {
        ...devices['Desktop Firefox'],
        storageState: path.resolve('e2e/.auth/storageState.json'),
      },
      dependencies: ['setup'],
      testIgnore: [/auth\.setup\.ts/],
    },

    {
      name: 'webkit-authed',
      use: {
        ...devices['Desktop Safari'],
        storageState: path.resolve('e2e/.auth/storageState.json'),
      },
      dependencies: ['setup'],
      testIgnore: [/auth\.setup\.ts/],
    },

    // 4. Mobile
    {
      name: 'mobile-chrome',
      use: {
        ...devices['Pixel 5'],
        storageState: path.resolve('e2e/.auth/storageState.json'),
      },
      dependencies: ['setup'],
      testIgnore: [/auth\.setup\.ts/],
    },

    {
      name: 'mobile-safari',
      use: {
        ...devices['iPhone 12'],
        storageState: path.resolve('e2e/.auth/storageState.json'),
      },
      dependencies: ['setup'],
      testIgnore: [/auth\.setup\.ts/],
    },

    // 5. Smoke — serial, no retries, @smoke tag required.
    // Reaproveita a sessão do `setup` (1 login real por suite): specs que
    // testam fluxo desautenticado limpam o estado via test.use explícito —
    // sem storageState, ~45 specs authed pulavam silenciosamente via
    // requireAuth/test.skip e o gate de smoke rodava vacuamente.
    {
      name: 'chromium-smoke',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 720 },
        storageState: path.resolve('e2e/.auth/storageState.json'),
      },
      dependencies: ['setup'],
      testMatch: [/smoke\.spec\.ts/],
      grep: /@smoke/,
      retries: 0,
      workers: 1, // E21: smoke serializado — storageState compartilhado + fail-fast determinístico
    },
  ],

  // E2E_BASE_URL também é usado por workflows que esperam que o Playwright
  // inicie o Vite em localhost. No CI efêmero, reutilizar o Vite que alguns
  // workflows sobem explicitamente; localmente, reutilização exige opt-in para
  // não executar contra outro serviço que esteja ocupando a porta.
  webServer: isLocalBaseUrl
    ? {
        command: localServerCommand,
        url: localBaseUrl,
        reuseExistingServer,
        timeout: useProductionPreview ? 240 * 1000 : 120 * 1000,
      }
    : undefined,
});
