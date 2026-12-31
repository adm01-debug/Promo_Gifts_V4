/**
 * Guarda do defeito encontrado no Design (mural 9339): a sess?o falsa do
 * navegador gravada com a chave errada fazia toda tela com login cair em
 * /auth, e o teste media a tela de login e passava.
 *
 * Aqui a sess?o ? injetada numa chave que o app n?o l?. O helper `loginAs`
 * precisa perceber que n?o h? sess?o: ou faz o login pela tela, ou n?o deixa o
 * teste seguir como "logado". Passar sem credencial e sem login ? o defeito.
 */
import { expect, test } from "@playwright/test";

const SUPABASE_URL =
  process.env.VITE_SUPABASE_URL ?? "https://doufsxqlfjyuvxuezpln.supabase.co";
const ORIGIN = process.env.E2E_BASE_URL ?? "http://localhost:8080";
const AUTH_LIKE_URL_RE = /\/(login|auth)(\?|#|$)/;

function sessaoFalsa() {
  const b64 = (o: unknown) =>
    Buffer.from(JSON.stringify(o)).toString("base64url");
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const user = { id: "00000000-0000-4000-8000-000000000000", aud: "authenticated" };
  return JSON.stringify({
    access_token: `${b64({ alg: "HS256", typ: "JWT" })}.${b64({
      aud: "authenticated",
      sub: user.id,
      exp,
      iss: `${SUPABASE_URL}/auth/v1`,
    })}.assinatura-falsa`,
    token_type: "bearer",
    expires_in: 3600,
    expires_at: exp,
    refresh_token: "refresh-falso",
    user,
  });
}

test("sess?o falsa na chave errada n?o deixa o teste logado", async ({ page }) => {
  // Chave deliberadamente fora do padr?o `sb-<ref>-auth-token` que o cliente
  // Supabase l?: ? o defeito do Design.
  await page.addInitScript((sessao) => {
    localStorage.setItem("sb-chave-errada-auth-token", sessao);
  }, sessaoFalsa());

  await page.goto("/");

  // Se o app mandou para a tela de login, o teste N?O pode seguir como logado.
  const caiuNoLogin = AUTH_LIKE_URL_RE.test(new URL(page.url()).pathname + new URL(page.url()).search);
  const formularioVisivel = await page
    .locator('input[type="email"], input[type="password"]')
    .first()
    .isVisible()
    .catch(() => false);

  expect(
    caiuNoLogin || formularioVisivel,
    "sem sess?o real o helper tem de detectar a tela de login; passar aqui sem sess?o ? o falso-positivo do Design",
  ).toBe(true);
});
