/**
 * Central de dados do backend.
 *
 * Cada tabela do banco que antes não tinha tela é descrita aqui por um objeto
 * `BackendDataTable`. O motor (`useBackendTable` + `BackendDataTableView`) deriva
 * colunas, busca e detalhe a partir das linhas devolvidas pelo próprio banco.
 */

export type BackendDataGroupId =
  | 'cadastros-categorias'
  | 'cadastros-papelaria'
  | 'catalogo-comercial'
  | 'embalagens-kits'
  | 'fornecedores'
  | 'ia-custo'
  | 'pipeline'
  | 'seguranca-auditoria'
  | 'visoes';

export interface BackendDataGroup {
  id: BackendDataGroupId;
  titulo: string;
  descricao: string;
}

export interface BackendDataTable {
  /** Nome da relação no schema `public`. */
  tabela: string;
  /** Título em português mostrado na lista e no cabeçalho. */
  titulo: string;
  /** Uma frase: o que a tabela guarda e para que serve no negócio. */
  descricao: string;
  grupo: BackendDataGroupId;
  /** Coluna de ordenação padrão (a mais recente primeiro quando for data). */
  ordenarPor?: string;
  /** Colunas a ler, quando a tabela tem coluna que nem o administrador lê direto. Padrão: todas. */
  colunas?: string[];
  /** `true` quando o padrão deve ser decrescente (logs, eventos). */
  decrescente?: boolean;
}

/** Colunas que nunca aparecem na tela nem na exportação. */
export const COLUNA_SENSIVEL =
  /(^|_)(token|secret|password|passwd|senha|hash|api_?key|authorization|cookie|jwt|private_?key|otp)(_|$)/i;

export function colunaVisivel(nome: string): boolean {
  return !COLUNA_SENSIVEL.test(nome);
}
