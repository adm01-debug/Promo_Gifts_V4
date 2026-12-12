import type { CelulaValor, LinhaTabela } from '@/hooks/admin/useBackendTable';

const MAX_TEXTO = 80;

export function formatarCelula(valor: CelulaValor | undefined): string {
  if (valor === null || valor === undefined) return '—';
  if (typeof valor === 'boolean') return valor ? 'sim' : 'não';
  if (typeof valor === 'object') return JSON.stringify(valor);
  const texto = String(valor);
  return texto.length > MAX_TEXTO ? `${texto.slice(0, MAX_TEXTO - 1)}…` : texto;
}

function escaparCsv(valor: CelulaValor | undefined): string {
  if (valor === null || valor === undefined) return '';
  const bruto = typeof valor === 'object' ? JSON.stringify(valor) : String(valor);
  // Neutraliza injeção de fórmula no Excel: texto que começa com = + - @ vira texto literal.
  const texto = typeof valor === 'string' && /^[=+\-@\t\r]/.test(bruto) ? `'${bruto}` : bruto;
  return /[",\n;]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

/** CSV da página atual, com BOM para o Excel abrir em UTF-8. */
export function linhasParaCsv(colunas: string[], linhas: LinhaTabela[]): string {
  const cabecalho = colunas.map(escaparCsv).join(';');
  const corpo = linhas.map((l) => colunas.map((c) => escaparCsv(l[c])).join(';'));
  return `\uFEFF${[cabecalho, ...corpo].join('\n')}`;
}
