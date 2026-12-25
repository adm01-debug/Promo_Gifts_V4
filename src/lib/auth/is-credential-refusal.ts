/**
 * Só a recusa da credencial pelo servidor (4xx, exceto 429) conta como tentativa
 * de login falha. Queda, timeout e falta de rede não dizem nada sobre a senha e
 * não podem alimentar o bloqueio por tentativas.
 */
export function isCredentialRefusal(error: { status?: number } | null | undefined): boolean {
  const status = error?.status ?? 0;
  return status >= 400 && status < 500 && status !== 429;
}
