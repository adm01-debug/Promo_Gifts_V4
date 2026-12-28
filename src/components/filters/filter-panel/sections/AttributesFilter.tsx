/**
 * Seção "Capacidade e Cadernos" do Super Filtro: faixa em ml, térmico e, para
 * cadernos, folhas mínimas, pauta, gramatura e cor do papel.
 */
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DebouncedPriceInput } from '@/components/filters/DebouncedPriceInput';
import { supabase } from '@/integrations/supabase/client';
import { fetchAllPages } from '@/lib/db/fetch-all-pages';
import type { FilterState } from '../types';

interface NotebookOptions {
  rulings: string[];
  weights: string[];
  colors: string[];
}

type ListKey = 'notebookPaperColors' | 'notebookPaperWeights' | 'notebookRulings';

interface SpecRow {
  ruling_name: string | null;
  weight_gsm: number | null;
  paper_color_name: string | null;
}

/** Só oferece o que existe nos cadernos cadastrados. */
function useNotebookOptions() {
  return useQuery({
    queryKey: ['notebook-filter-options'],
    staleTime: 30 * 60 * 1000,
    queryFn: async (): Promise<NotebookOptions> => {
      const rows = await fetchAllPages<SpecRow>((from, to) =>
        supabase
          .from('vw_product_notebook_complete')
          .select('ruling_name,weight_gsm,paper_color_name')
          .order('product_id', { ascending: true })
          .range(from, to),
      );
      const distinct = (values: Array<string | null>) =>
        [...new Set(values.flatMap((v) => (v ? [v] : [])))].sort((a, b) =>
          a.localeCompare(b, 'pt-BR', { numeric: true }),
        );
      return {
        rulings: distinct(rows.map((r) => r.ruling_name)),
        weights: distinct(rows.map((r) => (r.weight_gsm ? String(r.weight_gsm) : null))),
        colors: distinct(rows.map((r) => r.paper_color_name)),
      };
    },
  });
}

interface Props {
  filters: FilterState;
  onFilterChange: (filters: FilterState) => void;
}

export function AttributesFilter({ filters, onFilterChange }: Props) {
  const options = useNotebookOptions();

  const number = (key: 'capacityMaxMl' | 'capacityMinMl' | 'notebookMinSheets', label: string) => (
    <label className="flex-1 space-y-1 text-xs text-muted-foreground">
      {label}
      <DebouncedPriceInput
        value={filters[key] ?? 0}
        min={0}
        onChange={(value) => onFilterChange({ ...filters, [key]: Math.max(0, value) })}
      />
    </label>
  );

  const list = (key: ListKey, title: string, values: string[], suffix = '') => {
    const selected = filters[key] ?? [];
    return (
      values.length > 0 && (
        <fieldset className="space-y-1">
          <legend className="text-xs font-medium text-muted-foreground">{title}</legend>
          {values.map((value) => (
            <label key={value} className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={selected.includes(value)}
                onCheckedChange={(checked) =>
                  onFilterChange({
                    ...filters,
                    [key]: checked ? [...selected, value] : selected.filter((v) => v !== value),
                  })
                }
              />
              {value}
              {suffix}
            </label>
          ))}
        </fieldset>
      )
    );
  };

  return (
    <div className="space-y-3 px-1">
      <div className="flex gap-2">
        {number('capacityMinMl', 'Capacidade mínima (ml)')}
        {number('capacityMaxMl', 'máxima (ml)')}
      </div>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox
          checked={filters.isThermal === true}
          onCheckedChange={(checked) => onFilterChange({ ...filters, isThermal: checked === true })}
        />
        Somente térmicos
      </label>
      <div className="space-y-2 border-t pt-2">
        <p className="text-xs font-semibold">Cadernos</p>
        {number('notebookMinSheets', 'Mínimo de folhas')}
        {options.isError ? (
          <div role="alert" className="space-y-1 text-xs">
            <p className="text-destructive">Não foi possível carregar pauta e papel.</p>
            <Button size="sm" variant="outline" onClick={() => void options.refetch()}>
              Tentar novamente
            </Button>
          </div>
        ) : (
          <>
            {list('notebookRulings', 'Pauta', options.data?.rulings ?? [])}
            {list(
              'notebookPaperWeights',
              'Papel (gramatura)',
              options.data?.weights ?? [],
              ' g/m²',
            )}
            {list('notebookPaperColors', 'Cor do papel', options.data?.colors ?? [])}
          </>
        )}
      </div>
    </div>
  );
}
