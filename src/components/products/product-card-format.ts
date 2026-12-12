const priceFormatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const formatPrice = (price: number) => priceFormatter.format(price);

const STOCK_STATUS_COLOR: Record<string, string> = {
  'in-stock': 'in-stock',
  'low-stock': 'low-stock',
  'out-of-stock': 'out-of-stock',
};
export const getStockStatusColor = (status: string) => STOCK_STATUS_COLOR[status] ?? 'in-stock';

const STOCK_STATUS_LABEL: Record<string, string> = {
  'in-stock': 'Em estoque',
  'low-stock': 'Estoque baixo',
  'out-of-stock': 'Estoque zerado',
};
export const getStockStatusLabel = (status: string) => STOCK_STATUS_LABEL[status] ?? 'Em estoque';

/** Cor do texto do rótulo de estoque na listagem. */
export const getStockTextColor = (status: string) => {
  switch (status) {
    case 'low-stock':
      return 'text-warning';
    case 'out-of-stock':
      return 'text-destructive';
    default:
      return 'text-success';
  }
};
