/**
 * Helpers SSOT de autenticação para a suíte E2E.
 *
 * Política:
 *  - **Todo login UI** deve passar por `loginViaUI` ou `loginAs` — nunca usar
 *    `page.fill('#login-…')` ou `input[type=email]` em specs.
 *  - `loginAs` reaproveita `storageState` global gerado pelo `auth.setup`,
 *    apenas refazendo UI se a sessão não estiver presente.
 *  - Seletores vêm exclusivamente do SSOT `e2e/fixtures/selectors.ts`.
 *  - Asserts via `expect(page).toHaveURL(...)` (auto-retry do Playwright) —
 *    evita `waitForTimeout`.
 *
 * Uso típico:
 *   import { loginAs, loginViaUI, expectAuthenticated } from "../helpers/auth";
 *   await loginAs(page);                          // user comum
 *   await loginAs(page, "admin");                 // admin
 *   await loginViaUI(page, { email, password, expectFail: true });
 */
import { expect, type Page, type Request } from "@playwright/test";

import { Sel } from "../fixtures/selectors";
import { authSetupProducedNoSession, authStorageHasSyntheticSession, test } from "../fixtures/test-base";
import { rewriteCiSharedIpLockout } from "./ci-auth-lockout";
import { isMockAuthEnabled } from "./mock-auth";
import { gotoAndSettle, waitForRouteIdle } from "./nav";
import { clickTestId } from "./waits";

export interface LoginCreds {
  email: string;
  password: string;
  /** Quando true, espera permanecer em /login (validação/erro). */
  expectFail?: boolean;
  /** Timeout customizado para o redirect pós-login. */
  timeoutMs?: number;
}

export type Role = "user" | "admin" | "dev" | "editor" | "seller";

// /login é alias legado da rota canônica /auth — ambas renderizam <Auth/>.
// Se o signIn falha, a página pode permanecer em qualquer uma das duas; checar
// só /login faria loginViaUI "passar" com sessão inexistente (specs falhavam
// depois, opacos, redirecionados para /auth).
export const LOGIN_URL_RE = /\/(login|auth)(\?|#|$)/;
// Rotas públicas protegidas redirecionam para /auth (além de /login): a
// checagem de "já autenticado" precisa cobrir ambos ou o login nunca acontece.
const AUTH_LIKE_URL_RE = /\/(login|auth)(\?|#|$)/;

/**
 * Executa o fluxo de login via UI usando seletores SSOT.
 * Retorna `true` se autenticado, `false` se ficou na tela de login (esperado em
 * `expectFail: true`).
 */
export async function loginViaUI(page: Page, creds: LoginCreds): Promise<boolean> {
  // CI: signIn encadeia check-login (6s) + GoTrue + credentials.store (3s) +
  // profile/roles + guard de IP (get-visitor-info 2x10s -> ipify 5s ->
  // validate-access 2x10s, todos fail-open). Com edge/DB lentos a soma passa de
  // 45s: medido em CI (run 38766909249), o login que concluiu levou ~38s, e os demais foram
  // abortados pelo timeout do helper ANTES de escrever a linha success em
  // login_attempts (sem linha de falha também — o login estava em voo, não
  // recusado). O orçamento abaixo cobre o pior caso documentado dessa cadeia
  // sem relaxar o assert: continuar em /login ainda reprova.
  // v_products_public × 4 em paralelo durante "Iniciando Sistemas" pode levar
  // ~60s adicionais após o token (run 41858297363), totalizando >100s — ampliado
  // de 75s para 150s para cobrir esse pior caso observado em CI.
  const timeout = creds.timeoutMs ?? (process.env.CI ? 150_000 : 20_000);

  // O orcamento de cada teste (playwright.config.ts:37, 120 s) e MENOR que a
  // espera acima, de 150 s em CI: o runner abortava o teste antes de a espera
  // terminar, e por isso o diagnostico descrito acima nunca era escrito. Soma o
  // orcamento do login ao do teste, e so no teste que de fato faz login pela
  // tela — o limite global dos demais continua 120 s.
  test.info().setTimeout(test.info().timeout + timeout);
  const netLog = createNetworkLog(page);

  // Os e2e rodam contra a produção: sem isto, a conta de teste responde por ~95%
  // de login_attempts e esconde um ataque real no painel de segurança. O login
  // em si continua real; só o registro da tentativa é respondido aqui.
  // Sem unroute: a linha de sucesso é enviada depois do redirect.
  await page.route('**/functions/v1/log-login-attempt**', (route) =>
    route.fulfill({
      status: 200,
      headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, verified: true }),
    }),
  );

  // CI bypass: TURNSTILE_SECRET_KEY está configurado na edge function de produção,
  // mas em CI não há widget Turnstile disponível. Interceptamos check-login para
  // retornar allowed:true (o signInWithPassword do Supabase ainda roda de verdade).
  if (process.env.CI) {
    await page.route('**/functions/v1/check-login**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ allowed: true }),
      });
    });

    // O runner do GitHub compartilha IP entre jobs. Falhas de outras execuções
    // podem acionar o lockout da aplicação mesmo após credenciais, perfil e
    // roles válidos. Consulta a edge real e neutraliza somente esse motivo;
    // whitelist, cidade, autenticação e erros HTTP permanecem inalterados.
    await page.route('**/functions/v1/validate-access**', async (route) => {
      try {
        const response = await route.fetch();
        const payload = await response.json().catch(() => null);
        const rewritten = rewriteCiSharedIpLockout(true, response.status(), payload);
        await route.fulfill(rewritten ? { response, json: rewritten } : { response });
      } catch {
        // route.continue() pode lançar "Route is already handled!" quando outro
        // listener já tratou esta rota antes do catch — silenciar é seguro.
        try {
          await route.continue();
        } catch {
          /* já tratada */
        }
      }
    });
  }

  try {
    await gotoAndSettle(page, "/login");
  } catch (err) {
    netLog.stop();
    throw err;
  }

  const emailLoc = page.locator(Sel.login.email).first();
  const passLoc = page.locator(Sel.login.password).first();
  await emailLoc.waitFor({ state: "visible", timeout: 10_000 });

  // Duas tentativas no máximo, e a segunda SÓ quando a primeira caiu por falha de
  // infraestrutura no gateway de auth — 5xx ou erro de rede em auth/v1/token.
  // Medido em 18/12/2026: `POST auth/v1/token -> 504 (35194ms)` reprovou o mesmo job
  // em 4 PRs de uma vez (#5537, #5578, #5579, #5589), sem defeito nenhum no código;
  // a própria aplicação reagiu certo, mostrando o toast "Sistema em Manutenção".
  // Credencial inválida responde 4xx, nunca entra aqui, e segue reprovando na 1ª.
  try {
    for (let tentativa = 1; tentativa <= 2; tentativa++) {
      if (tentativa > 1) {
        await gotoAndSettle(page, "/login");
        await emailLoc.waitFor({ state: "visible", timeout: 10_000 });
      }
      await emailLoc.fill(creds.email);
      await passLoc.fill(creds.password);

      await clickTestId(page, "login-submit");

      if (creds.expectFail) {
        // Continua em /login OU mostra mensagem de erro — auto-retry expect.
        await expect(page, "esperado falhar e permanecer em /login").toHaveURL(
          LOGIN_URL_RE,
          { timeout: 8_000 },
        );
        return false;
      }

      // Sucesso = saiu da tela de auth (login falho também permanece em /auth,
      // então checar só /login abriria falso-positivo).
      // E02: captura URL e status atual no timeout para diagnóstico em 1 run.
      try {
        await expect(page, "esperado redirect para fora da tela de login").not.toHaveURL(
          AUTH_LIKE_URL_RE,
          { timeout },
        );
        break;
      } catch (err) {
        const infra = netLog.infraFailure();
        if (infra && tentativa === 1) {
          console.warn(
            `[loginViaUI] gateway de auth fora do ar (${infra}) — 2ª tentativa.`,
          );
          continue;
        }
        const currentUrl = page.url();
        // O início do body é só o painel de marca (igual em qualquer estado do
        // form) — o que diferencia "em voo" de "recusado" é o botão de submit e os
        // toasts, além da linha do tempo das chamadas Supabase.
        const submitText = await page
          .getByTestId("login-submit")
          .first()
          .textContent({ timeout: 2_000 })
          .catch(() => "(botão ausente)");
        const toastText = await page
          .locator('[data-sonner-toast], [role="status"], [role="alert"]')
          .allTextContents()
          .catch(() => [] as string[]);
        throw new Error(
          `[loginViaUI] Timeout aguardando redirect pós-login.\n` +
            `  Tentativa: ${tentativa} de 2${infra ? ` (infra: ${infra})` : ""}\n` +
            `  URL atual: ${currentUrl}\n` +
            `  Botão submit: ${String(submitText).trim().slice(0, 80)}\n` +
            `  Toasts: ${toastText.map((t) => t.trim().slice(0, 160)).join(" | ") || "(nenhum)"}\n` +
            `  Chamadas Supabase (${timeout}ms de espera):\n${netLog.dump()}\n` +
            `  Causa original: ${String(err)}`,
        );
      }
    }
  } finally {
    // O route de log-login-attempt e registrado sempre (nao so em CI), entao o
    // unroute tambem: sem isto ele fica valendo nos logins seguintes da mesma
    // page, e um teste que queira exercitar o registro real nao consegue.
    await page.unroute('**/functions/v1/log-login-attempt**').catch(() => undefined);
    if (process.env.CI) {
      await Promise.all([
        page.unroute('**/functions/v1/check-login**').catch(() => undefined),
        page.unroute('**/functions/v1/validate-access**').catch(() => undefined),
      ]);
    }
    netLog.stop();
  }
  await waitForRouteIdle(page);
  return true;
}

/**
 * Linha do tempo das chamadas ao Supabase (auth/functions/rest) durante o login:
 * duração e status das concluídas e idade das ainda pendentes. Só é lida no
 * caminho de falha — diferencia login lento (requests pendentes/lentas) de login
 * recusado (toast + 4xx) sem precisar de trace (que fica fora dos artefatos).
 */
function createNetworkLog(page: Page) {
  const startedAt = Date.now();
  const pending = new Map<unknown, { label: string; t0: number }>();
  const done: string[] = [];
  const label = (url: string, method: string): string | null => {
    const m = /\/(auth\/v1|functions\/v1|rest\/v1)\/([^?]*)/.exec(url);
    if (m) return `${method} ${m[1]}/${m[2]}`;
    try { if (new URL(url).hostname === 'api.ipify.org') return `${method} ipify`; } catch {}
    return null;
  };
  const onRequest = (req: Request) => {
    const l = label(req.url(), req.method());
    if (l) pending.set(req, { label: l, t0: Date.now() });
  };
  // Falha de INFRAESTRUTURA no gateway de auth (5xx ou erro de rede), distinta de
  // login recusado (4xx). Só a primeira habilita nova tentativa: credencial
  // inválida responde 400 e continua reprovando.
  const infra: string[] = [];
  const finish = (req: Request, status: string) => {
    const p = pending.get(req);
    if (!p) return;
    pending.delete(req);
    done.push(`    +${p.t0 - startedAt}ms ${p.label} -> ${status} (${Date.now() - p.t0}ms)`);
    if (
      p.label.includes("auth/v1/token") &&
      (/^5\d\d$/.test(status) || status.startsWith("FAILED"))
    ) {
      infra.push(`${p.label} -> ${status}`);
    }
  };
  const onFinished = async (req: Request) => {
    const res = await req.response().catch(() => null);
    finish(req, String(res?.status() ?? "?"));
  };
  const onFailed = (req: Request) =>
    finish(req, `FAILED ${req.failure()?.errorText ?? ""}`.trim());
  page.on("request", onRequest);
  page.on("requestfinished", onFinished);
  page.on("requestfailed", onFailed);
  return {
    dump(): string {
      const now = Date.now();
      const open = [...pending.values()].map(
        (p) => `    +${p.t0 - startedAt}ms ${p.label} -> PENDENTE há ${now - p.t0}ms`,
      );
      return [...done.slice(-25), ...open].join("\n") || "    (nenhuma chamada observada)";
    },
    /** 5xx/erro de rede no gateway de auth — infra fora do ar, não login recusado. */
    infraFailure(): string | null {
      return infra.length ? infra.join("; ") : null;
    },
    stop() {
      page.off("request", onRequest);
      page.off("requestfinished", onFinished);
      page.off("requestfailed", onFailed);
    },
  };
}

/**
 * Faz login com a credencial do papel solicitado, reaproveitando o
 * `storageState` quando já existe sessão. Marca o teste como `skip` se as
 * variáveis de ambiente não estiverem configuradas.
 */

/**
 * E193 - em E2E_MOCK_AUTH o projeto publico (chromium-public) nao recebe o
 * storageState do auth.setup. Injeta a sessao sintetica (localStorage +
 * cookie sentinela) na origem corrente antes do primeiro goto, para o app
 * reconhecer o usuario ficticio do banco descartavel.
 */
async function injectSyntheticSession(page: Page): Promise<void> {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const storagePath = path.resolve(process.cwd(), "e2e/.auth/storageState.json");
  const state = JSON.parse(fs.readFileSync(storagePath, "utf-8")) as {
    cookies?: { name?: string; value?: string; domain?: string }[];
    origins?: { origin?: string; localStorage?: { name?: string; value?: string }[] }[];
  };
  const origin = new URL(process.env.E2E_BASE_URL || "http://127.0.0.1:8199").origin;
  const originEntry = (state.origins ?? []).find((o) => o.origin === origin);
  const entries = originEntry?.localStorage ?? [];
  if (entries.length === 0) return;
  await page.addInitScript((items: { name?: string; value?: string }[]) => {
    for (const item of items) {
      if (item.name && item.value) window.localStorage.setItem(item.name, item.value);
    }
  }, entries);
  const sentinel = (state.cookies ?? []).find((c) => c.name === "e2e-mock-auth");
  if (sentinel) {
    await page.context().addCookies([
      {
        name: sentinel.name ?? "e2e-mock-auth",
        value: sentinel.value ?? "1",
        domain: new URL(origin).hostname,
        path: "/",
      },
    ]);
  }
}
export async function loginAs(page: Page, role: Role = "user"): Promise<void> {
  // Projetos autenticados dependem do storageState do auth.setup. Fora de CI,
  // quando o setup degrada ele grava `{cookies: [], origins: []}`; a? cada spec
  // ainda tentava o mesmo login pela tela e queimava at? 150 s antes de falhar.
  // Com sess?o ausente, pula na hora. Em CI o pr?prio setup lan?a (E21), ent?o
  // este caminho n?o ? alcan?ado l?. Token vencido durante a su?te N?O entra
  // aqui: o navegador renova a sess?o e o login via UI segue valendo.
  const projectName = test.info().project.name;
  const usesSetupStorage =
    projectName === "chromium-smoke" ||
    projectName.endsWith("-authed") ||
    projectName.startsWith("mobile-");
  if (usesSetupStorage && authSetupProducedNoSession()) {
    test.skip(true, "Auth setup n?o produziu sess?o ? spec autenticado pulado");
    return;
  }

  // E193: com autentica??o mock (E2E_MOCK_AUTH=1) a sess?o vem do storageState
  // sint?tico gerado pelo `auth.setup`; n?o existe credencial real para o login
  // via UI e a su?te roda com o usu?rio fict?cio no banco descart?vel. S? pula
  // se a sess?o mock n?o existir ? antes o skip era incondicional e escondia
  // todos os specs autenticados (pulado n?o ? verde).
  if (isMockAuthEnabled()) {
    if (!authStorageHasSyntheticSession()) {
      test.skip(true, "E2E_MOCK_AUTH=1 sem storageState mock ? rode `node scripts/e2e-mock-auth-setup.mjs`");
      return;
    }
    await injectSyntheticSession(page);
    await gotoAndSettle(page, "/");
    await dismissOnboardingTour(page);
    return;
  }

  const email = role === "dev" ? process.env.E2E_DEV_EMAIL :
                role === "admin" ? process.env.E2E_ADMIN_EMAIL :
                role === "editor" ? (process.env.E2E_MANAGER_EMAIL || process.env.E2E_ADMIN_EMAIL) :
                role === "seller" ? process.env.E2E_SELLER_EMAIL :
                process.env.E2E_USER_EMAIL;
  const password = role === "dev" ? process.env.E2E_DEV_PASSWORD :
                   role === "admin" ? process.env.E2E_ADMIN_PASSWORD :
                   role === "editor" ? (process.env.E2E_MANAGER_PASSWORD || process.env.E2E_ADMIN_PASSWORD) :
                   role === "seller" ? process.env.E2E_SELLER_PASSWORD :
                   process.env.E2E_USER_PASSWORD;

  if (!email || !password) {
    // E21 — modo estrito: em CI (push/schedule), credentials ausentes = falha imediata.
    // Em pull_request de fork, o GitHub retém secrets — degradar graciosamente.
    const isForkPR = process.env.CI && process.env.GITHUB_EVENT_NAME === 'pull_request';
    if (process.env.CI && !isForkPR) {
      throw new Error(
        `[loginAs] E21 — modo estrito: E2E_${role.toUpperCase()}_EMAIL/PASSWORD ausentes em CI.`,
      );
    }
    test.skip(true, `Credenciais E2E_${role.toUpperCase()}_EMAIL/PASSWORD ausentes`);
    return;
  }

  // Se já estamos autenticados (storageState aplicado pelo project), uma
  // visita rápida à home não deve cair em tela de auth nem exibir o form.
  // URL sozinha não basta: "/" pode não redirecionar (landing pública) ou ir
  // para /auth em vez de /login — em ambos os casos URL diz "autenticado" sem
  // sessão, e os specs corriam deslogados (falso-negativo silencioso).
  await gotoAndSettle(page, "/");
  const onAuthPage = AUTH_LIKE_URL_RE.test(page.url());
  const loginFormVisible = await page
    .locator(Sel.login.email)
    .first()
    .isVisible()
    .catch(() => false);
  if (onAuthPage || loginFormVisible) {
    await loginViaUI(page, { email: email!, password: password! });
  }

  await dismissOnboardingTour(page);
}

/**
 * O tour de onboarding (`user_onboarding.has_completed_tour=false`) abre um
 * overlay full-screen ("Passo 1 de 13") que intercepta cliques em qualquer
 * página autenticada. Clica em "Pular" se aparecer — marca o tour como
 * concluído para a conta E2E e libera a interação com a página.
 */
export async function dismissOnboardingTour(page: Page): Promise<void> {
  const skipBtn = page.getByRole("button", { name: "Pular" }).first();
  try {
    // O tour aparece de forma assíncrona (fetch de user_onboarding).
    await skipBtn.waitFor({ state: "visible", timeout: 4_000 });
    await skipBtn.click();
    await skipBtn.waitFor({ state: "hidden", timeout: 5_000 }).catch(() => {});
  } catch {
    // Tour não apareceu — nada a fazer.
  }
}

/**
 * Encerra a sessão atual via UI (best-effort). Se não houver controle de
 * usuário visível, faz fallback removendo o storage manualmente.
 */
export async function logout(page: Page): Promise<void> {
  await page.context().clearCookies().catch(() => {});
  await page.evaluate(() => {
    try { localStorage.clear(); sessionStorage.clear(); } catch { /* noop */ }
  }).catch(() => {});
  await gotoAndSettle(page, "/login");
  await expect(page).toHaveURL(LOGIN_URL_RE, { timeout: 8_000 });
}

/** Asserts reutilizáveis. */
export async function expectAuthenticated(page: Page): Promise<void> {
  await expect(page, "deveria estar autenticado").not.toHaveURL(LOGIN_URL_RE, {
    timeout: 5_000,
  });
}

export async function expectUnauthenticated(page: Page): Promise<void> {
  await expect(page, "deveria estar deslogado / em /login").toHaveURL(LOGIN_URL_RE, {
    timeout: 5_000,
  });
}
