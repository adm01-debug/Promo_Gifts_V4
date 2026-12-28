/** Tipos do cliente PostgREST usados por `rest-native.ts` (arquivo próprio pelo limite de tamanho, Gate 1). */
type RestError = { message: string };
type RestCountMode = 'estimated' | 'exact' | 'planned';
export type RestQueryResult = {
  data: Record<string, unknown>[] | null;
  error: RestError | null;
  count: number | null;
};
export type RestQuery = PromiseLike<RestQueryResult> & {
  eq: (column: string, value: unknown) => RestQuery;
  in: (column: string, values: readonly unknown[]) => RestQuery;
  is: (column: string, value: null) => RestQuery;
  gte: (column: string, value: unknown) => RestQuery;
  lte: (column: string, value: unknown) => RestQuery;
  gt: (column: string, value: unknown) => RestQuery;
  lt: (column: string, value: unknown) => RestQuery;
  like: (column: string, value: unknown) => RestQuery;
  ilike: (column: string, value: unknown) => RestQuery;
  neq: (column: string, value: unknown) => RestQuery;
  not: (column: string, operator: string, value: unknown) => RestQuery;
  order: (column: string, options: { ascending: boolean }) => RestQuery;
  range: (from: number, to: number) => RestQuery;
};
export type RestNativeClient = {
  from: (table: string) => {
    select: (columns: string, options?: { count?: RestCountMode; head?: boolean }) => RestQuery;
  };
};
