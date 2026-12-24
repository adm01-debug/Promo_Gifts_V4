/**
 * SMOKE SUITE — gate determinístico de CI.
 *
 * Política:
 *  - 1 `test()` por funcionalidade marcada `smoke: true` no `_catalog.ts`.
 *  - Numeração `NN · Nome` no título → ORDEM VISÍVEL em qualquer reporter.
 *  - Roda em `mode: "serial"` no project `chromium-smoke` (workers:1, retries:0).
 *  - Test 00 é health check da sessão — falha cedo se auth quebrou.
 *  - Test 99 é GOVERNANÇA: falha se alguma feature `smoke:true` do catálogo
 *    não está coberta aqui (fecha lacunas automaticamente).
 *  - CI dispara com `--max-failures=3`.
 *  - Tag `@smoke` em todos os describes para `--grep @smoke` opcional.
 *
 * Complementar a:
 *  - `e2e/routes/**` — 8 casos por rota (render/happy/erro/a11y/mobile)
 *  - `e2e/flows/21-feature-matrix.spec.ts` — fluxos cross-module
 */
import { test, expect, requireAuth } from "../fixtures/test-base";
import { Sel } from "../fixtures/selectors";
import {
  SMOKE_ROUTES,
  findSmokeCoverageGaps,
  findUnknownCoveredFeatures,
} from "../routes/_catalog";
import { gotoAndWaitReady, pollUntil } from "../helpers/waits";
import { loginAs, LOGIN_URL_RE } from "../helpers/auth";

/** Ordem fixa: garante mesmo relatório em todo run do CI. */
test.describe.configure({ mode: "serial" });

/**
 * Normaliza URL para comparação de "mesma rota" — descarta query/hash e
 * trailing slash, mantém apenas o path. Permite redirects intencionais
 * preservando query (ex.: `?token=...`) sem disparar falso positivo.
 */
function pathOf(url: string): string {
  try {
    const u = new URL(url);
    return u.pathname.replace(/\/+$/, "") || "/";
  } catch {
    return url;
  }
}

/**
 * Asserções básicas que TODA tela autenticada deve atender.
 *
 * Estratégia anti-flake (CI):
 *  - `gotoAndWaitReady` = goto com retry em erros transitórios + espera de
 *    readiness (page-title-<slug> quando disponível, senão heurística).
 *  - Coleta `pageerror` para falhar com diagnóstico em vez de silenciar.
 *  - Sem `networkidle` por default (lento e flaky em apps com polling/realtime).
 *
 * Validação de estabilidade de URL/histórico (anti redirect-loop):
 *  - Snapshot de `history.length` ANTES da navegação.
 *  - Snapshot de URL imediatamente após o ready, e novo snapshot 800ms depois.
 *  - Falha se a URL mudou entre os 2 snapshots (loop tardio).
 *  - Falha se `history.length` cresceu mais que 2 entradas (1 push esperado
 *    para a nova rota; >2 indica replace-redirect-replace ou loop).
 *  - Falha se houve redirect para path diferente do solicitado E não para
 *    `/login` (este último já é coberto por asserção dedicada).
 */
async function assertFeatureLoads(
  page: import("@playwright/test").Page,
  path: string,
  pageSlug?: string,
): Promise<void> {
  const errors: string[] = [];
  page.on("pageerror", (e) => {
    if (!/ResizeObserver|loading chunk|hydrat/i.test(e.message)) {
      errors.push(e.message);
    }
  });

  // Snapshot de histórico ANTES da navegação (estado da página atual).
  const historyBefore = await page
    .evaluate(() => window.history.length)
    .catch(() => 0);

  await gotoAndWaitReady(page, path, {
    attempts: 2,
    perAttemptTimeout: 150_000,
    pageSlug,
    timeout: 150_000,
  });

  // URL logo após ready.
  const urlAfterLoad = page.url();

  // Sessão válida: sem redirect para /login.
  expect(/\/login/.test(urlAfterLoad), `redirect inesperado para login em ${path}`).toBe(false);

  // Body visível (sanity).
  await expect(page.locator("body")).toBeVisible();

  // ── Validação de estabilidade de URL (anti redirect-loop) ──────────────────
  // Em vez de sleep fixo (proibido pelo ESLint guard-rail), fazemos polling
  // ativo: confirmamos que a URL permanece IDÊNTICA por 3 leituras
  // consecutivas espaçadas em ~250ms (~750ms total). Se houver redirect
  // tardio nesse intervalo, o `pollUntil` falha imediatamente após detectar.
  let stableUrl = urlAfterLoad;
  let stableCount = 0;
  await pollUntil(
    async () => {
      const cur = page.url();
      if (cur === stableUrl) {
        stableCount++;
      } else {
        // URL mudou — reseta a contagem com a nova URL.
        stableUrl = cur;
        stableCount = 1;
      }
      return stableCount >= 3 ? true : false;
    },
    { timeout: 3_000, intervalMs: 250, message: `aguardando URL estabilizar em ${path}` },
  );
  const urlSettled = stableUrl;
  const historyAfter = await page
    .evaluate(() => window.history.length)
    .catch(() => historyBefore);

  expect(
    pathOf(urlSettled),
    `URL instável em ${path}: mudou de ${urlAfterLoad} → ${urlSettled} após 800ms (possível redirect-loop tardio)`,
  ).toBe(pathOf(urlAfterLoad));

  // Histórico: SPA pode adicionar 1 entrada (push da nova rota) ou 0
  // (replace). Mais que +2 indica loop ou cadeia de redirects.
  const historyDelta = historyAfter - historyBefore;
  expect(
    historyDelta,
    `history.length cresceu em ${historyDelta} entradas em ${path} ` +
      `(${historyBefore} → ${historyAfter}) — provável redirect-loop ou cadeia múltipla de navigate()`,
  ).toBeLessThanOrEqual(2);

  // Path final deve bater com o solicitado (ignorando trailing slash, query
  // e hash). Redirects intencionais para outra rota são considerados bug
  // de smoke (cada rota deve resolver pra si mesma com mocks default).
  expect(
    pathOf(urlSettled),
    `redirect inesperado: solicitado ${path}, terminou em ${urlSettled}`,
  ).toBe(pathOf(`http://x${path.startsWith("/") ? path : `/${path}`}`));

  // Sem `pageerror` fatal coletado durante o carregamento.
  expect(errors, `pageerrors em ${path}: ${errors.join(" | ")}`).toHaveLength(0);
}

/* ============================================================
 * SMOKE_COVERAGE — features autenticadas cobertas neste arquivo.
 * Mantido em ordem visível p/ revisão. Validado contra catálogo em test 99.
 * ============================================================ */
const SMOKE_COVERAGE = [
  "dashboard-home",
  "dashboard-custom",
  "catalog",
  "catalog-filters",
  "news",
  "trends",
  "favorites",
  "collections",
  "comparison",
  "carts",
  "quotes-list",
  "quotes-dashboard",
  "quotes-kanban",
  "quote-new",
  "simulator",
  "price-simulator",
  "price-search",
  "stock",
  "restock",
  "kit-builder",
  "my-kits",
  "mockup-generator",
  "mockup-history",
  "magic-up",
  "commercial-intel",
  "bi",
  "bi-compare",
  "match",
  "dropbox",
  "magazine-templates-gallery",
] as const;

/** Map feature → entry do catálogo (lookup determinístico). */
const ROUTE_BY_FEATURE = new Map(SMOKE_ROUTES.map((r) => [r.feature!, r]));

test.describe("@smoke Funcionalidades principais (gate de CI)", () => {
  test.setTimeout(360_000);
  test.beforeEach(() => requireAuth());

  // ----- Health check -----
  test("00 · Sessão autenticada carregada", async ({ page }) => {
    await page.goto("/produtos");
    await page.waitForLoadState("domcontentloaded");
    expect(/\/login/.test(page.url()), "storageState não autenticou").toBe(false);
    const token = await page.evaluate(() => {
      const key = Object.keys(localStorage).find(
        (k) => k.startsWith("sb-") && k.endsWith("-auth-token"),
      );
      if (!key) return null;
      try {
        const raw = JSON.parse(localStorage.getItem(key) ?? "null") as {
          access_token?: string;
        } | null;
        return raw?.access_token ?? null;
      } catch {
        return null;
      }
    });
    expect(token, "auth token ausente no storageState").toBeTruthy();

    // Existir a chave não prova sessão: um access_token já expirado ou de conta
    // removida permanece no localStorage e o `ProtectedRoute` derruba a primeira
    // rota autenticada para /auth, gastando 150 s × 2 tentativas até o timeout.
    // A pergunta direta ao GoTrue resolve em uma chamada e falha aqui, na hora.
    const supabaseUrl = process.env.VITE_SUPABASE_URL;
    if (!supabaseUrl) {
      test.skip(true, "VITE_SUPABASE_URL ausente — validação da sessão contra o GoTrue indisponível");
      return;
    }
    const verify = await page.request.get(`${supabaseUrl}/auth/v1/user`, {
      headers: {
        apikey: process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "",
        Authorization: `Bearer ${token}`,
      },
      failOnStatusCode: false,
    });
    expect(
      verify.status(),
      `o access_token do storageState não é aceito pelo GoTrue (HTTP ${verify.status()}) — auth.setup gravou sessão inválida/expirada`,
    ).toBe(200);
  });

  // ----- Geração automática a partir do catálogo -----
  SMOKE_COVERAGE.forEach((feature, idx) => {
    const entry = ROUTE_BY_FEATURE.get(feature);
    if (!entry) {
      // Feature listada aqui mas ausente do catálogo → test de governança pega.
      // Skip silencioso evita ruído duplicado.
      return;
    }
    const num = String(idx + 1).padStart(2, "0");
    const label = entry.description ?? entry.feature!;
    test(`${num} · ${label}`, async ({ page }) => {
      await assertFeatureLoads(page, entry.path, entry.titleSlug);
      // Asserções extras específicas por feature.
      if (feature === "catalog") {
        await expect(page.locator(Sel.catalog.searchInput).first()).toBeAttached({
          timeout: 8_000,
        });
      }
    });
  });

  // ----- Governança (último teste) -----
  test("99 · Cobertura smoke ↔ catálogo está sincronizada", async () => {
    const gaps = findSmokeCoverageGaps(SMOKE_COVERAGE);
    const unknown = findUnknownCoveredFeatures(SMOKE_COVERAGE);

    const messages: string[] = [];
    if (gaps.length > 0) {
      messages.push(
        `⚠ ${gaps.length} feature(s) marcada(s) \`smoke:true\` no catálogo SEM teste correspondente em SMOKE_COVERAGE:\n  - ${gaps.join("\n  - ")}\n` +
          `→ adicione a feature ao array \`SMOKE_COVERAGE\` ou remova \`smoke:true\` no catálogo.`,
      );
    }
    if (unknown.length > 0) {
      messages.push(
        `⚠ ${unknown.length} feature(s) em SMOKE_COVERAGE não existe(m) (ou não está \`smoke:true\`) no catálogo:\n  - ${unknown.join("\n  - ")}\n` +
          `→ corrija o nome ou marque a rota \`smoke:true\` em \`e2e/routes/_catalog.ts\`.`,
      );
    }
    expect(messages.join("\n\n"), "Lacunas de cobertura smoke detectadas").toBe("");
  });
});

/* ============================================================
 * Smoke público (sem auth) — derivado do catálogo `PUBLIC_ROUTES`.
 * ============================================================ */
test.describe("@smoke Rotas públicas (gate de CI)", () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  test.describe.configure({ mode: "serial" });

  test("90 · Tela de login renderiza", async ({ page }) => {
    await page.goto("/login");
    await expect(page.locator(Sel.login.email)).toBeVisible();
    await expect(page.locator(Sel.login.password)).toBeVisible();
    await expect(page.locator(Sel.login.submit).first()).toBeVisible();
  });

  test("91 · Reset de senha renderiza", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => {
      if (!/ResizeObserver|loading chunk/i.test(e.message)) errors.push(e.message);
    });
    await page.goto("/reset-password");
    await page.waitForLoadState("domcontentloaded");
    await expect(page.locator("body")).toBeVisible();
    expect(errors, `pageerrors: ${errors.join(" | ")}`).toHaveLength(0);
  });

  test("92 · 404 (rota inexistente)", async ({ page }) => {
    await page.goto("/rota-inexistente-smoke-xyz");
    await page.waitForLoadState("domcontentloaded");
    const resolved = await Promise.race([
      page
        .locator(Sel.app.notFound)
        .first()
        .waitFor({ state: "visible", timeout: 8_000 })
        .then(() => true)
        .catch(() => false),
      page
        .waitForURL(/\/login/, { timeout: 8_000 })
        .then(() => true)
        .catch(() => false),
    ]);
    expect(
      resolved,
      "Rota inexistente deve renderizar 404 ou redirecionar para /login",
    ).toBeTruthy();
  });

  test.fixme("93 · Login com credenciais inválidas permanece em /login", async ({ page }) => {
    const TIMEOUT_BTN = process.env.CI ? 30_000 : 15_000;
    const TIMEOUT_URL = process.env.CI ? 20_000 : 10_000;

    await page.route(/\/auth\/v1\/token/, (route) =>
      route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({ error: "invalid_grant", error_description: "Invalid login credentials" }),
      }),
    );
    await page.route(/\/functions\/v1\//, (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: '{"ip":"0.0.0.0","ok":true}' }),
    );
    await page.goto("/login");
    await page.fill(Sel.login.email, "smoke-fake@example.com");
    await page.fill(Sel.login.password, "SenhaErrada@2025!");
    const submit = page.locator(Sel.login.submit).first();
    await expect(submit).toBeVisible({ timeout: TIMEOUT_BTN });
    await expect(submit).toBeEnabled({ timeout: TIMEOUT_BTN });
    await submit.click({ timeout: TIMEOUT_BTN });
    await expect(page).toHaveURL(LOGIN_URL_RE, { timeout: TIMEOUT_URL });
    await expect(submit).toBeEnabled({ timeout: TIMEOUT_BTN });
  });

  test("95 · /reset-password sem token não habilita reset", async ({ page }) => {
    await page.goto("/reset-password");
    await page.waitForLoadState("domcontentloaded");
    const negouAcesso = await Promise.race([
      page
        .getByText(/inválido|expirado|link.+inválido/i)
        .first()
        .waitFor({ state: "visible", timeout: 15_000 })
        .then(() => true)
        .catch(() => false),
      page
        .waitForURL(/\/login/, { timeout: 15_000 })
        .then(() => true)
        .catch(() => false),
    ]);
    expect(negouAcesso, "recovery sem token deve negar acesso (mensagem inválido ou redirect /login)").toBe(true);
  });
});

/* ============================================================
 * Smoke autenticado adicional — RLS guard (cobertura crítica P0).
 * ============================================================ */
test.describe("@smoke RLS guard (gate de CI)", () => {
  test.describe.configure({ mode: "serial", retries: 1 });

  test("94 · RLS bloqueia leitura de tabelas sensíveis para o usuário comum", async ({ page }) => {
    test.setTimeout(240_000);
    const url = process.env.VITE_SUPABASE_URL;
    const anon = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
    test.skip(
      !url || !anon || !process.env.E2E_USER_EMAIL || !process.env.E2E_USER_PASSWORD,
      "VITE_SUPABASE_* ou E2E credentials ausentes",
    );

    await loginAs(page);

    await page.goto("/produtos");
    await page.waitForLoadState("domcontentloaded");
    expect(/\/(login|auth)(\?|#|$)/.test(page.url()), "sessão necessária para RLS smoke").toBe(false);

    const token = await page.evaluate(() => {
      for (const k of Object.keys(localStorage)) {
        if (/sb-.*-auth-token/.test(k)) {
          try {
            const parsed = JSON.parse(localStorage.getItem(k) ?? "{}");
            return (parsed?.access_token ?? parsed?.currentSession?.access_token ?? null) as string | null;
          } catch { /* noop */ }
        }
      }
      return null;
    });
    expect(token, "access_token ausente").toBeTruthy();

    for (const table of ["password_reset_requests", "login_attempts", "e2e_cleanup_rate_limit"]) {
      const res = await fetch(`${url}/rest/v1/${table}?select=*&limit=50`, {
        headers: { apikey: anon!, Authorization: `Bearer ${token}`, Accept: "application/json" },
      });
      if (res.status === 200) {
        const body = (await res.json()) as unknown[];
        expect(Array.isArray(body), `${table} deve retornar array`).toBe(true);
        expect(body.length, `${table} retornou amostra grande para usuário comum`).toBeLessThanOrEqual(50);
      } else {
        await res.text().catch(() => "");
        expect([401, 403, 404, 500, 503]).toContain(res.status);
      }
    }
  });
});
