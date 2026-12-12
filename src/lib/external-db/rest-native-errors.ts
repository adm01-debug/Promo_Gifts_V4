/**
 * Erros tipados do REST nativo (`rest-native.ts`). Arquivo proprio para nao
 * inflar `rest-native.ts` (baseline de tamanho, Gate 1).
 */

/**
 * Issue #537 — escrita (update/delete) com escopo array-vazio.
 *
 * Escolha consciente: **erro tipado**, nao no-op silencioso. `UPDATE ... WHERE id IN ()`
 * afeta zero linhas, mas um escopo vazio em escrita quase sempre e bug de call-site
 * (filtro montado sem os ids). Falha alto e cedo, antes do PostgREST, em vez de
 * depender de um 400 acidental (`invalid input syntax for type uuid: "__no_match__"`).
 */
export class EmptyWriteScopeError extends Error {
  readonly code = 'REST_NATIVE_EMPTY_WRITE_SCOPE';
  readonly table: string;
  readonly operation: string;
  readonly column: string;
  constructor(table: string, operation: string, column: string) {
    super(
      `rest-native: ${operation} on '${table}' with empty-array filter '${column}' — zero rows would be affected; fix the call-site.`,
    );
    this.name = 'EmptyWriteScopeError';
    this.table = table;
    this.operation = operation;
    this.column = column;
  }
}
