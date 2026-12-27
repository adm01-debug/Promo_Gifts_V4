/**
 * Indicadores do gerenciador de produtos. "Ativos" e "Sem estoque" são contados no
 * servidor, com os mesmos filtros da lista. O preço médio só existe para a página.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { dbInvoke } from '@/lib/db/postgrest';
import { logger } from '@/lib/logger';
import type { ProductFilters } from '../products/ProductFiltersBar';

export function filtrosDoServidor(filtros: ProductFilters): Record<string, unknown> {
  const saida: Record<string, unknown> = {};
  if (filtros.category_id) saida.category_id = filtros.category_id;
  if (filtros.supplier_id) saida.supplier_id = filtros.supplier_id;
  if (filtros.is_active !== undefined && filtros.is_active !== 'all') {
    saida.is_active = filtros.is_active;
    saida.active = filtros.is_active;
  }
  // Preço e kit vão na consulta para o resultado e a contagem valerem no catálogo inteiro.
  // `between` aceita piso/teto na mesma coluna; limite ausente não vira predicado.
  const piso = typeof filtros.price_min === 'number' && filtros.price_min > 0;
  const teto = typeof filtros.price_max === 'number' && filtros.price_max > 0;
  if (piso || teto) {
    saida.sale_price = {
      op: 'between',
      value: [piso ? filtros.price_min : null, teto ? filtros.price_max : null],
    };
  }
  if (filtros.is_kit) saida.is_kit = true;
  return saida;
}

async function contar(filters: Record<string, unknown>): Promise<number> {
  const resultado = await dbInvoke<{ id: string }>({
    table: 'products',
    operation: 'select',
    select: 'id',
    filters,
    limit: 1,
    countMode: 'exact',
  });
  return resultado.count ?? 0;
}

interface ProdutoDaPagina {
  is_active: boolean | null;
  price: number;
  stock: number | null;
}

export function useProductKpis(
  produtos: ProdutoDaPagina[],
  busca: string,
  filtros: ProductFilters,
) {
  const [servidor, setServidor] = useState<{ ativos: number; semEstoque: number } | null>(null);
  const pedidoRef = useRef(0);

  // Recontar quando chega uma página nova: busca e filtros só valem depois dela.
  useEffect(() => {
    const pedido = ++pedidoRef.current;
    const base = filtrosDoServidor(filtros);
    // A consulta de contagem não aplica faixa de preço; nesse caso vale só a página.
    if (base.sale_price) {
      setServidor(null);
      return;
    }
    const comuns = busca ? { ...base, _search: busca } : base;
    const somenteInativos = base.is_active === false;
    const contagens = async () => {
      try {
        const [ativos, semEstoque] = await Promise.all([
          somenteInativos ? 0 : contar({ ...comuns, is_active: true }),
          contar({
            ...comuns,
            is_active: !somenteInativos,
            stock_quantity: { op: 'lte', value: 0 },
          }),
        ]);
        if (pedido === pedidoRef.current) setServidor({ ativos, semEstoque });
      } catch (err) {
        logger.warn('[useProductKpis] contagem no servidor indisponível', err);
        if (pedido === pedidoRef.current) setServidor(null);
      }
    };
    void contagens();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [produtos]);

  return useMemo(() => {
    const ativosNaPagina = produtos.filter((p) => p.is_active).length;
    return {
      active: servidor?.ativos ?? ativosNaPagina,
      inactive: produtos.length - ativosNaPagina,
      noStock: servidor?.semEstoque ?? produtos.filter((p) => (p.stock ?? 0) <= 0).length,
      avgPrice: produtos.length
        ? produtos.reduce((soma, p) => soma + p.price, 0) / produtos.length
        : 0,
      isPageLevel: servidor === null,
    };
  }, [produtos, servidor]);
}
