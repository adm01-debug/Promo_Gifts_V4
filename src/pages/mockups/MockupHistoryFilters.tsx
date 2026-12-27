import { Search, User } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

export type HistoryPeriod = '30' | '7' | '90' | 'all';

const PERIODS: ReadonlyArray<{ value: HistoryPeriod; label: string }> = [
  { value: 'all', label: 'Todo período' },
  { value: '7', label: '7 dias' },
  { value: '30', label: '30 dias' },
  { value: '90', label: '90 dias' },
];

const isHistoryPeriod = (value: string): value is HistoryPeriod =>
  PERIODS.some((p) => p.value === value);

/** Início do período em ISO, ou `null` quando não há recorte. */
export function historyPeriodStart(period: HistoryPeriod, now = new Date()): string | null {
  if (period === 'all') return null;
  return new Date(now.getTime() - Number(period) * 24 * 60 * 60 * 1000).toISOString();
}

interface MockupHistoryFiltersProps {
  search: string;
  onSearchChange: (value: string) => void;
  client: string;
  onClientChange: (value: string) => void;
  period: HistoryPeriod;
  onPeriodChange: (value: HistoryPeriod) => void;
}

export function MockupHistoryFilters({
  search,
  onSearchChange,
  client,
  onClientChange,
  period,
  onPeriodChange,
}: MockupHistoryFiltersProps) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-3 pt-6 md:flex-row md:items-center">
        <div className="relative w-full max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Buscar mockups por produto, SKU ou técnica"
            placeholder="Buscar por produto, SKU ou técnica..."
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            className="pl-9"
          />
        </div>
        <div className="relative w-full max-w-xs">
          <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Filtrar por cliente"
            placeholder="Cliente..."
            value={client}
            onChange={(e) => onClientChange(e.target.value)}
            className="pl-9"
          />
        </div>
        <Tabs
          value={period}
          onValueChange={(value) => {
            if (isHistoryPeriod(value)) onPeriodChange(value);
          }}
        >
          <TabsList aria-label="Período">
            {PERIODS.map((p) => (
              <TabsTrigger key={p.value} value={p.value}>
                {p.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </CardContent>
    </Card>
  );
}
