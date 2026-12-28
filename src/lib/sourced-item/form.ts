/** Preenchimento do quadro do item fora do catálogo: conferência e montagem do pedido. */
import type { CostUnit, QuoteRequestData, SourcedItemInput } from './types';

export interface SourcedFormValues {
  name: string;
  catalogProductId: string | null;
  quantity: string;
  supplierName: string;
  crmSupplierId: string | null;
  note: string;
  file: File | null;
  cost: string;
  unit: CostUnit;
  piecesPerUnit: string;
  engravingIncluded: boolean;
  freightIncluded: boolean;
  ipiIncluded: boolean;
}

export const emptyForm = (name: string): SourcedFormValues => ({
  name,
  catalogProductId: null,
  quantity: '1',
  supplierName: '',
  crmSupplierId: null,
  note: '',
  file: null,
  cost: '',
  unit: 'peca',
  piecesPerUnit: '',
  engravingIncluded: false,
  freightIncluded: false,
  ipiIncluded: false,
});

/** "12,50", "1.234,56" e "12.50" viram número; o que não for um número positivo vira `null`. */
export function parseAmount(text: string): number | null {
  const clean = text.replace(/\s|R\$/g, '');
  const thousands = /^[1-9]\d{0,2}(\.\d{3})+$/.test(clean);
  const normalized =
    clean.includes(',') || thousands ? clean.replace(/\./g, '').replace(',', '.') : clean;
  if (!/^\d{1,10}(\.\d{1,4})?$/.test(normalized)) return null;
  const value = Number(normalized);
  return value > 0 ? value : null;
}

export function parseCount(text: string): number | null {
  if (!/^\d{1,9}$/.test(text.trim())) return null;
  const value = Number(text.trim());
  return value > 0 ? value : null;
}

export function formProblem(values: SourcedFormValues, withCost: boolean): string | null {
  const name = values.name.trim();
  if (name.length < 3 || name.length > 200) return 'Escreva o nome do item (de 3 a 200 letras).';
  if (!parseCount(values.quantity)) return 'Informe a quantidade.';
  if (!withCost) return null;
  if (!parseAmount(values.cost)) return 'Informe o valor do fornecedor, maior que zero.';
  if (!values.supplierName.trim()) return 'Informe o fornecedor.';
  if (values.unit === 'lote' && !parseCount(values.piecesPerUnit)) {
    return 'Diga quantas peças vêm no lote.';
  }
  return null;
}

export function quoteRequestOf(
  values: SourcedFormValues,
  photoPath: string | null,
): QuoteRequestData {
  return {
    crm_supplier_id: values.crmSupplierId,
    note: values.note.trim() || null,
    photo_path: photoPath,
    supplier_name: values.supplierName.trim() || null,
  };
}

/** Sem `withCost` o valor digitado não entra no pedido, mesmo que esteja preenchido. */
export function formInput(
  values: SourcedFormValues,
  {
    organizationId,
    photoPath,
    withCost,
  }: { organizationId: string; photoPath: string | null; withCost: boolean },
): SourcedItemInput {
  const cost = withCost ? parseAmount(values.cost) : null;
  return {
    organizationId,
    name: values.name.trim(),
    quantity: parseCount(values.quantity) ?? 0,
    catalogProductId: values.catalogProductId,
    crmSupplierId: values.crmSupplierId,
    supplierName: values.supplierName.trim() || null,
    photoPath,
    note: values.note.trim() || null,
    cost:
      cost === null
        ? null
        : {
            cost,
            unit: values.unit,
            piecesPerUnit: values.unit === 'lote' ? parseCount(values.piecesPerUnit) : null,
            engravingIncluded: values.engravingIncluded,
            freightIncluded: values.freightIncluded,
            ipiIncluded: values.ipiIncluded,
          },
  };
}
