export function fmtMs(n: number | null | undefined) {
  if (n === null || n === undefined) return '—';
  if (n >= 1000) return `${(n / 1000).toFixed(2)}s`;
  return `${n}ms`;
}

export function statusTone(rate: number, warn = 1, danger = 5) {
  if (rate >= danger) return 'destructive';
  if (rate >= warn) return 'warning';
  return 'muted';
}
