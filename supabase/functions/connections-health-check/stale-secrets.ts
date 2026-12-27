export interface SecretDate {
  secret_name: string;
  changed_at: string | null;
}

/**
 * Nomes de segredo cuja troca MAIS RECENTE (registro de rotação ou edição da
 * credencial) é anterior ao corte. Uma troca nova anula os registros antigos.
 */
export function staleSecretNames(dates: SecretDate[], cutoffIso: string): string[] {
  const latest = new Map<string, number>();
  for (const { secret_name, changed_at } of dates) {
    const time = changed_at ? Date.parse(changed_at) : Number.NaN;
    if (Number.isNaN(time)) continue;
    latest.set(secret_name, Math.max(time, latest.get(secret_name) ?? 0));
  }
  const cutoff = Date.parse(cutoffIso);
  return [...latest]
    .filter(([, time]) => time < cutoff)
    .map(([name]) => name)
    .sort();
}
