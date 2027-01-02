/**
 * Situação do estoque na tela do produto (E571): próxima chegada e hora do dado.
 * Datas de previsão são `YYYY-MM-DD` e são comparadas como texto: passar por `Date` mudaria o dia pelo fuso.
 */
const TIME_ZONE = 'America/Sao_Paulo';

export type ForecastSource = Partial<
  Record<`next_date_${1 | 2 | 3 | 4 | 5 | 6}`, string | null> &
    Record<`next_quantity_${1 | 2 | 3 | 4 | 5 | 6}`, number | null>
> & { is_active?: boolean | null };

export interface NextArrival {
  date: string;
  /** `null` quando o fornecedor informou a data sem a quantidade. */
  quantity: number | null;
}

const SLOTS = [1, 2, 3, 4, 5, 6] as const;

function isValidDateKey(value: string): boolean {
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/** Previsão futura (de hoje em diante) mais próxima; mesma data soma as quantidades. */
export function pickNextArrival(
  sources: readonly ForecastSource[],
  now: Date = new Date(),
): NextArrival | null {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(now);
  let next: NextArrival | null = null;

  for (const source of sources) {
    if (source.is_active === false) continue;
    for (const slot of SLOTS) {
      const date = source[`next_date_${slot}`];
      if (!date || !isValidDateKey(date) || date < today) continue;
      const raw = source[`next_quantity_${slot}`];
      const quantity = typeof raw === 'number' && raw > 0 ? raw : null;
      if (!next || date < next.date) next = { date, quantity };
      else if (date === next.date && quantity) {
        next = { date, quantity: (next.quantity ?? 0) + quantity };
      }
    }
  }

  return next;
}

export function formatNextArrival({ date, quantity }: NextArrival): string {
  const [year, month, day] = date.split('-');
  const amount = quantity ? ` (${quantity.toLocaleString('pt-BR')} un.)` : '';
  return `Próxima chegada: ${day}/${month}/${year}${amount}`;
}

/** Nunca usa a hora atual no lugar de um carimbo ausente ou inválido. */
export function formatStockInformedAt(stockSyncedAt: string | null): string {
  const date = stockSyncedAt ? new Date(stockSyncedAt) : null;
  if (!date || Number.isNaN(date.getTime())) return 'Data do estoque não informada';

  const day = date.toLocaleDateString('pt-BR', { timeZone: TIME_ZONE });
  const time = date.toLocaleTimeString('pt-BR', {
    timeZone: TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
  });
  return `Estoque informado em ${day} às ${time}`;
}

/** `unsupported`: o banco ainda não tem a consulta de CONSULTE; a tela segue mostrando só o número. */
export type StockConsultStatus = 'error' | 'loading' | 'ready' | 'unsupported';

/** Textos do estoque de uma cor. Zero só vira "Sem estoque" depois de confirmado que não é CONSULTE. */
export function describeStock(stock: number, isConsult: boolean, status: StockConsultStatus) {
  const uniform = (text: string, isZero = false) => ({
    chip: text,
    full: text,
    aria: text,
    isZero,
  });

  if (isConsult) return uniform('Sob consulta');
  if (stock === 0 && status === 'ready') return uniform('Sem estoque', true);
  if (stock === 0 && status !== 'unsupported') {
    return {
      ...uniform('estoque não conferido'),
      chip: status === 'loading' ? '…' : '—',
    };
  }

  const amount = stock.toLocaleString('pt-BR');
  return {
    chip: stock >= 1000 ? `${(stock / 1000).toFixed(1)}k` : amount,
    full: `${amount} un.`,
    aria: `${stock} unidades`,
    isZero: stock === 0,
  };
}
