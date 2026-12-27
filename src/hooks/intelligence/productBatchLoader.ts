/**
 * Agrupa leituras por produto feitas no mesmo instante em uma única consulta `IN (...)`.
 */

/** Janela curta: junta os cards montados no mesmo quadro sem atraso perceptível. */
const WINDOW_MS = 10;
/** Teto de linhas por resposta do PostgREST; acima dele a resposta viria cortada em silêncio. */
const MAX_ROWS = 1000;

interface Waiter<T> {
  resolve: (rows: T[]) => void;
  reject: (reason: unknown) => void;
}

/** Consulta de um lote. Quem chama escreve o nome da tabela, para o catálogo de referências conferir. */
type ConsultaDeLote<T> = (query: {
  filters: { product_id: string[] | string };
  limit: number;
}) => Promise<{ records: T[] }>;

export function createProductBatchLoader<T extends { product_id?: string | null }>(
  consultar: ConsultaDeLote<T>,
  rowsPerProduct: number,
): (productId: string) => Promise<T[]> {
  const chunkSize = Math.min(100, Math.floor(MAX_ROWS / rowsPerProduct));
  let queue = new Map<string, Array<Waiter<T>>>();

  const run = async (chunk: Array<[string, Array<Waiter<T>>]>) => {
    try {
      const { records } = await consultar({
        filters: { product_id: chunk.length === 1 ? chunk[0][0] : chunk.map(([id]) => id) },
        limit: chunk.length * rowsPerProduct,
      });
      for (const [id, waiters] of chunk) {
        const rows = chunk.length === 1 ? records : records.filter((row) => row.product_id === id);
        waiters.forEach((w) => w.resolve(rows));
      }
    } catch (err) {
      chunk.forEach(([, waiters]) => waiters.forEach((w) => w.reject(err)));
    }
  };

  const flush = () => {
    const pending = [...queue];
    queue = new Map();
    for (let i = 0; i < pending.length; i += chunkSize) void run(pending.slice(i, i + chunkSize));
  };

  return (productId) =>
    new Promise<T[]>((resolve, reject) => {
      if (queue.size === 0) setTimeout(flush, WINDOW_MS);
      const waiters = queue.get(productId) ?? [];
      waiters.push({ resolve, reject });
      queue.set(productId, waiters);
    });
}
