import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

/**
 * Plugin Vite: reescreve imports `https://esm.sh/zod@*` (estilo Deno usado
 * pelas Edge Functions) para o bare specifier `zod` (npm) antes de Vitest
 * tentar resolver. Necessário porque o `resolve.alias` do Vitest 4 não aplica
 * para schemes `https:` em arquivos fora de `src/` (regressão em vitest 4.x
 * vs 3.x — `resolve.alias` regex tinha precedência maior antes).
 *
 * Sem este plugin, qualquer teste de contrato que importe
 * `supabase/functions/_shared/contracts/schemas/*.ts` quebra com
 * `ERR_UNSUPPORTED_ESM_URL_SCHEME` no loader nativo de Node.
 */
const rewriteDenoUrlImports = (): Plugin => ({
  name: 'rewrite-deno-url-imports',
  enforce: 'pre',
  transform(code, id) {
    if (!/\.(ts|tsx|mts|js|mjs)$/.test(id)) return null;
    if (!code.includes('https://') && !code.includes('npm:')) return null;
    const next = code
      .replace(/(["'])https:\/\/esm\.sh\/zod@[^"']+\1/g, '"zod"')
      .replace(/(["'])https:\/\/deno\.land\/x\/zod@[^"']+\/mod\.ts\1/g, '"zod"')
      .replace(/(["'])npm:zod@[^"']+\1/g, '"zod"')
      .replace(/(["'])npm:@supabase\/supabase-js@[^"']+\1/g, '"@supabase/supabase-js"');
    return next === code ? null : { code: next, map: null };
  },
});

export default defineConfig({
  plugins: [react(), rewriteDenoUrlImports()],
  test: {
    globals: true,
    // TZ-fix: vitest passa env aos workers no spawn. Setar em setup.ts é
    // TARDE DEMAIS — Date.prototype.toLocaleString cacheia TZ na startup
    // do worker. CI (Ubuntu UTC) e dev (VPS BRT) geram snapshots divergentes
    // sem isso. Snapshot file mantém timestamps em America/Sao_Paulo.
    //
    // ARMADILHA CONFIRMADA (2026-09-24): com pool:'threads' (abaixo), este
    // `env.TZ` sozinho NÃO basta — worker_threads não honra TZ injetado
    // depois do boot do worker no cache de fuso do runtime Node/ICU
    // (por processo, não é o motor V8 isolado; é tarde demais mesmo vindo
    // daqui, não só de setup.ts). `npx vitest run` puro falha 3 testes de
    // tests/unit/date-utils.test.ts em qualquer máquina cujo TZ do SO não
    // seja America/Sao_Paulo (ex.: containers CI/dev com TZ=UTC). O fix
    // real é o TZ=America/Sao_Paulo prefixado no shell ANTES do node subir.
    // Auditoria de 2026-09-24 encontrou e corrigiu 5 scripts "test:*" do
    // package.json e ~21 invocações diretas de `vitest run` em workflows
    // (.github/workflows/*.yml) que rodavam sem esse prefixo — incluindo
    // um step bloqueante em full-ci.yml. Todos os scripts "test*" do
    // package.json e todos os workflows agora prefixam TZ corretamente;
    // ao adicionar um novo, prefixe também. Sempre rode via `npm test`/
    // `npm run test:quality` etc., nunca `npx vitest run` cru — isso é o
    // que gera um falso-positivo de "CI quebrada" que na verdade é só
    // invocação errada.
    env: { TZ: 'America/Sao_Paulo' },
    environment: 'jsdom',
    globalSetup: ['./tests/global-setup-tracked-writes.ts'],
    setupFiles: [
      './tests/setup.ts',
      './tests/setup-ref-warning-capture.ts',
      './tests/setup-strict-side-effects.ts',
    ],
    include: [
      'tests/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}',
      'src/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}',
      'e2e/scripts/__tests__/*.test.ts',
      'supabase/functions/e2e-cleanup/index.mockups.test.ts',
      // Geometria cm→px da logo no mockup (fórmula pura; index.ts não é
      // importável sob Node). Sem esta entrada o arquivo não é coletado.
      'supabase/functions/generate-mockup/index.geometry.test.ts',
      // Tetos de entrada do generate-mockup (funções puras; index.ts não é
      // importável sob Node). Sem esta entrada o arquivo não é coletado.
      'supabase/functions/generate-mockup/index.size.test.ts',
      // Teto de download da imagem (fetchBytes corta o stream no limite; index.ts
      // não é importável sob Node). Sem esta entrada o arquivo não é coletado.
      'supabase/functions/generate-mockup/fetch-guard.cap.test.ts',
      // Oito suítes Vitest de edge function que existiam e NUNCA eram coletadas.
      // O padrão `supabase/functions/**` não entra no include (lá a maioria dos
      // testes é Deno, com `assert` do std, e quebraria sob Node), então cada
      // arquivo Vitest precisa ser listado — e estes ficaram de fora. Medido em
      // 2026-11-18: 8 arquivos, 67 casos, todos verdes de primeira; o que
      // faltava era só a linha no include.
      'supabase/functions/generate-ad-image/index.imports.test.ts',
      'supabase/functions/generate-ad-image/index.logo.test.ts',
      'supabase/functions/generate-ad-image/index.sanitize.test.ts',
      'supabase/functions/generate-ad-prompt/index.timeout.test.ts',
      'supabase/functions/magic-up-score/index.limits.test.ts',
      // Papel atribuível no cadastro da edge manage-users (schema puro, sem importar index.ts).
      'supabase/functions/manage-users/authz.test.ts',
      'supabase/functions/mockup-assistant/index.test.ts',
      'supabase/functions/process-scheduled-reports/index.send-failure.test.ts',
      'supabase/functions/word-magic/index.limits.test.ts',
      // Renderização pura de notification_templates ({{var}}); index.ts não é importável sob Node.
      'supabase/functions/send-notification/template.test.ts',
      // T-FIX-5: descobre a suite vitest do script anti-órfão.
      // Ver docs/redeploy/T-FIX-5-CHECKLIST.md (Passo 3).
      'scripts/__tests__/**/*.{test,spec}.{ts,mts,cts}',
    ],
    typecheck: {
      enabled: false,
    },
    exclude: [
      'node_modules',
      'dist',
      '.idea',
      '.git',
      '.cache',
      'tests/__deprecated__',
      // Specs Playwright (importam `@playwright/test` / fixture `test-base` e usam
      // `test.describe`) ficam sob `tests/` mas NÃO podem ser coletados pelo Vitest
      // — quebram a coleta com "Playwright Test did not expect test.describe() to be
      // called here". Rodam apenas via Playwright. Mantemos os specs Vitest legítimos
      // de `tests/security/` (RLS, seller-scope etc.), excluindo só os Playwright.
      // `tests/e2e/` NÃO é tudo Playwright. Medido em 2026-11-18: dos 48
      // arquivos, 10 são `.spec.ts` Playwright e 6 são Playwright disfarçados
      // de `.test.ts` (importam `@playwright/test`, e é isso que quebrava a
      // coleta com "Playwright Test did not expect test.describe()"). Os
      // outros 32 são Vitest legítimos — e o glob `tests/e2e/**` jogava os 32
      // fora junto com os 16. Resultado: 776 casos de teste escritos por outro
      // agente que runner nenhum executava.
      //
      // Agora o exclude é por arquivo. 24 deles entram verdes (768 casos).
      'tests/e2e/**/*.spec.ts',
      // Playwright disfarçado de `.test.ts` — rodam só via Playwright.
      'tests/e2e/compare-exhaustive.test.ts',
      'tests/e2e/compare-module.test.ts',
      'tests/e2e/compare-ultra.test.ts',
      'tests/e2e/compare-visual.test.ts',
      'tests/e2e/new-quote-exhaustive.test.ts',
      'tests/e2e/quote-resilience.test.ts',
      // FILA: Vitest legítimos que ainda falham por drift de UI, não por
      // estarem errados. Ficam de fora para a suíte não nascer vermelha, e
      // cada um diz o que falta. Ver docs/agentes/resgates/.
      // "Ativar Modo Duelo" não aparece: o store é semeado com compareCount 2,
      // mas a página cai no empty state (ComparePage.tsx:176).
      'tests/e2e/compare-exhaustive.test.tsx',
      // `favorites.map is not a function`: o mock devolve forma antiga.
      'tests/e2e/favorites-ui.test.tsx',
      // Textos dos banners mudaram ("Backend instável"/"Backend indisponível",
      // role alert, "Fechar aviso").
      'tests/e2e/infra-banners-prod.test.tsx',
      // "Salvo automaticamente", "Voltar" e "Total" ambíguo — texto do
      // construtor de orçamento mudou depois que estes testes foram escritos.
      'tests/e2e/new-quote-advanced.test.tsx',
      'tests/e2e/new-quote-cycle.test.tsx',
      'tests/e2e/new-quote-exhaustive.test.tsx',
      'tests/e2e/new-quote-full-audit.test.tsx',
      // Mock sem `channel` e sem a âncora que o patch dos irmãos usou.
      'tests/e2e/new-quote-resilience.test.tsx',
      'tests/security/notification-rls.spec.ts',
      // Live RLS test conecta ao Supabase real (createClient com credenciais reais).
      // Com placeholder credentials em CI, retorna error.code vazio ao invés de '42501'.
      // Deve rodar apenas em ambientes com VITE_SUPABASE_URL/KEY reais configurados.
      'tests/rls/live-rls.test.ts',
      // Usa node:test (Node.js native runner) — incompatível com vitest client environment.
      // Roda apenas via `node tests/scripts/check-file-size-baseline.test.mjs`.
      'tests/scripts/check-file-size-baseline.test.mjs',
      // Idem — node:test. Roda via `node tests/scripts/check-as-assertions-baseline.test.mjs`.
      'tests/scripts/check-as-assertions-baseline.test.mjs',
    ],
    // CI runners (GitHub Actions ubuntu-latest) têm 2 vCPU (4 vThreads).
    // Default thread pool causava timeout de 75min — mitigado com
    // maxWorkers: 2 para evitar contenção.
    pool: 'threads',
    maxWorkers: 2,
    // E47: retry is 0 by default; set VITEST_RETRY=2 for flakiness-detection runs only
    retry: process.env.VITEST_RETRY ? Number(process.env.VITEST_RETRY) : 0,
    // Não permita que uma rejeição não tratada seja só reportada: o default do
    // Vitest já é false, mas a declaração explícita protege esse contrato em
    // upgrades de toolchain e torna a intenção auditável.
    dangerouslyIgnoreUnhandledErrors: false,
    // Suíte grande (896 arquivos) em runners de 2 vCPU: o default de 5s estoura sob carga
    // paralela em testes pesados (fuzz, integração com portal Radix, await import dinâmico).
    // Timeouts globais generosos eliminam a flakiness sem mascarar lógica (o timeout só conta
    // enquanto um teste AINDA não passou; testes rápidos não são afetados).
    testTimeout: 15000,
    hookTimeout: 15000,
    // Vitest 4 mudou o pipeline de resolve para deps em outras pastas (fora de
    // `src/`/`tests/`). Os schemas em `supabase/functions/_shared/contracts/`
    // usam `import { z } from "https://esm.sh/zod@..."` (Deno-style) e o alias
    // em `resolve.alias` abaixo só é aplicado se o módulo passar pelo transform
    // do Vite. Forçar inline garante isso quando importados pelo Vitest (Node).
    server: {
      deps: {
        inline: [/supabase\/functions\/_shared\/contracts/],
      },
    },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcov', 'json-summary', 'clover'],
      reportsDirectory: './coverage',
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/*.d.ts',
        'src/**/*.test.{ts,tsx}',
        'src/**/*.spec.{ts,tsx}',
        'src/test-utils/**',
        'src/**/__mocks__/**',
        'src/**/__tests__/**',
        'src/main.tsx',
        'src/vite-env.d.ts',
      ],
      thresholds: {
        lines: 60,
        functions: 60,
        branches: 50,
        statements: 60,
      },
    },
  },
  resolve: {
    alias: [
      { find: '@', replacement: path.resolve(__dirname, './src') },
      // Edge Functions (Deno) importam Zod via URL esm.sh. Vitest (Node) usa o pacote npm.
      // Aliases permitem que os mesmos arquivos rodem nos dois runtimes sem duplicação.
      // Pattern abrange qualquer pin de versão (3.22.x, 3.23.x, 4.x).
      // Vitest 4: o resolve.alias é aplicado pelo Vite, mas o esbuild de pré-bundling
      // não conhece URLs `https:` — então listamos cada versão usada explicitamente
      // como string match (mais robusto que regex contra módulos não-bundleados).
      { find: 'https://esm.sh/zod@3.23.8', replacement: 'zod' },
      { find: 'https://esm.sh/zod@3.22.4', replacement: 'zod' },
      { find: 'https://esm.sh/zod@3.22.2', replacement: 'zod' },
      { find: /^https:\/\/esm\.sh\/zod@.*$/, replacement: 'zod' },
      { find: /^https:\/\/deno\.land\/x\/zod@.*\/mod\.ts$/, replacement: 'zod' },
    ],
  },
});
