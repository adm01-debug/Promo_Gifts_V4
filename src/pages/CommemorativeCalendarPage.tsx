/**
 * /calendario-comemorativo — o ano inteiro de datas comemorativas e os produtos
 * já ligados a cada uma.
 *
 * O banco tem 45 datas ativas e 35.005 vínculos ativos (7.421 produtos) que não
 * apareciam em tela nenhuma. A data selecionada vai para a query string
 * (?data=slug) para o vendedor poder mandar o link para alguém.
 */
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarDays, Package } from 'lucide-react';
import { PageSEO } from '@/components/seo/PageSEO';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { CommemorativeDateProductsPanel } from '@/components/calendar/CommemorativeDateProductsPanel';
import {
  MONTH_NAMES,
  daysUntil,
  groupByMonth,
  isInCampaign,
  useCampaignHighlights,
  useCommemorativeCalendar,
  useProductsByCommemorativeDate,
  type CommemorativeDate,
} from '@/hooks/calendar/useCommemorativeCalendar';
import { DateAdminDialog } from '@/components/calendar/date-admin/DateAdminDialog';
import { useAuth } from '@/contexts/AuthContext';

const CATEGORIAS: { value: string; label: string }[] = [
  { value: 'todas', label: 'Todas' },
  { value: 'comercial', label: 'Comercial' },
  { value: 'geral', label: 'Geral' },
  { value: 'profissional', label: 'Profissional' },
  { value: 'cultural', label: 'Cultural' },
  { value: 'religioso', label: 'Religioso' },
];

function DateChip({
  date,
  hoje,
  selecionada,
  onSelect,
}: {
  date: CommemorativeDate;
  hoje: Date;
  selecionada: boolean;
  onSelect: (date: CommemorativeDate) => void;
}) {
  const dias = daysUntil(date, hoje);
  const campanha = isInCampaign(date, hoje);
  return (
    <button
      type="button"
      data-testid="date-chip"
      onClick={() => onSelect(date)}
      aria-pressed={selecionada}
      className={`flex w-full items-center gap-2 rounded-md border px-2 py-1.5 text-left text-sm transition-colors hover:bg-accent/60 ${
        selecionada ? 'border-primary bg-primary/5' : ''
      } ${campanha ? 'ring-1 ring-amber-400/60' : ''}`}
    >
      <span
        aria-hidden
        className="h-2.5 w-2.5 shrink-0 rounded-full"
        style={{ backgroundColor: date.colorHex ?? '#94a3b8' }}
      />
      <span className="min-w-0 flex-1 truncate">{date.name}</span>
      <span className="shrink-0 text-xs text-muted-foreground">
        {date.formattedDate ?? 'variável'}
      </span>
      <Badge variant={date.productCount > 0 ? 'secondary' : 'outline'} className="shrink-0">
        {date.productCount}
      </Badge>
      {campanha && dias !== null && (
        <span className="shrink-0 text-xs font-medium text-amber-600 dark:text-amber-400">
          {dias}d
        </span>
      )}
    </button>
  );
}

export default function CommemorativeCalendarPage() {
  const { isAdmin } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [categoria, setCategoria] = useState('todas');
  const [soComProdutos, setSoComProdutos] = useState(false);
  const [page, setPage] = useState(0);
  const [busca, setBusca] = useState('');

  const hoje = useMemo(() => new Date(), []);
  const calendario = useCommemorativeCalendar();
  const datas = useMemo(() => calendario.data ?? [], [calendario.data]);

  const slugSelecionado = searchParams.get('data');
  const selecionada = useMemo(
    () => datas.find((d) => d.slug === slugSelecionado) ?? null,
    [datas, slugSelecionado],
  );

  const produtos = useProductsByCommemorativeDate(selecionada?.id ?? null, page);
  const destaques = useCampaignHighlights(calendario.data, hoje);

  // Troca de data recomeça a paginação e o filtro local.
  useEffect(() => {
    setPage(0);
    setBusca('');
  }, [slugSelecionado]);

  const filtradas = useMemo(
    () =>
      datas.filter(
        (d) =>
          (categoria === 'todas' || d.category === categoria) &&
          (!soComProdutos || d.productCount > 0),
      ),
    [datas, categoria, soComProdutos],
  );
  const meses = useMemo(() => groupByMonth(filtradas), [filtradas]);
  const totalVinculos = useMemo(() => datas.reduce((acc, d) => acc + d.productCount, 0), [datas]);

  function selecionar(date: CommemorativeDate) {
    const next = new URLSearchParams(searchParams);
    if (date.slug === slugSelecionado) next.delete('data');
    else next.set('data', date.slug);
    setSearchParams(next, { replace: false });
  }

  return (
    <>
      <PageSEO
        title="Calendário de datas comemorativas"
        description="O ano inteiro de datas comemorativas e os produtos já ligados a cada data."
        path="/calendario-comemorativo"
        noIndex
      />
      <div className="mx-auto w-full max-w-[1920px] animate-fade-in space-y-4 px-3 py-3 pb-24 sm:px-4 sm:py-4 md:pb-6 lg:px-6 xl:px-8">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-primary/10 p-3">
            <CalendarDays className="h-8 w-8 text-primary" />
          </div>
          <div>
            <h1
              data-testid="page-title-calendario"
              className="font-display text-3xl font-bold tracking-tight"
            >
              Calendário de datas
            </h1>
            <p className="text-muted-foreground">
              Clique numa data para ver os produtos que já estão ligados a ela
            </p>
          </div>
          {isAdmin && (
            <div className="ml-auto">
              <DateAdminDialog />
            </div>
          )}
        </div>

        {calendario.error && (
          <Card className="border-destructive/40">
            <CardContent className="py-4 text-sm">
              <p className="font-medium text-destructive">
                Não foi possível carregar o calendário.
              </p>
              <p className="mt-1 text-muted-foreground">
                {calendario.error instanceof Error
                  ? calendario.error.message
                  : 'Erro desconhecido.'}
              </p>
            </CardContent>
          </Card>
        )}

        {destaques.length > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Hora de montar a oferta
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {destaques.map(({ date, dias }) => (
                <button
                  key={date.id}
                  type="button"
                  data-testid="campaign-highlight"
                  onClick={() => selecionar(date)}
                  className="flex items-center gap-2 rounded-md border border-amber-400/60 bg-amber-50/60 px-3 py-1.5 text-sm hover:bg-amber-100/60 dark:bg-amber-950/20"
                >
                  <span className="font-medium">{date.name}</span>
                  <span className="text-xs text-muted-foreground">em {dias} dia(s)</span>
                  <Badge variant="secondary">{date.productCount}</Badge>
                </button>
              ))}
            </CardContent>
          </Card>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {CATEGORIAS.map((c) => (
            <Button
              key={c.value}
              size="sm"
              variant={categoria === c.value ? 'default' : 'outline'}
              onClick={() => setCategoria(c.value)}
            >
              {c.label}
            </Button>
          ))}
          <Button
            size="sm"
            variant={soComProdutos ? 'default' : 'outline'}
            onClick={() => setSoComProdutos((v) => !v)}
            className="gap-1.5"
          >
            <Package className="h-3.5 w-3.5" />
            Só com produtos
          </Button>
          <span className="ml-auto text-sm text-muted-foreground">
            <span data-testid="total-vinculos">{totalVinculos}</span> vínculo(s) em {datas.length}{' '}
            data(s)
          </span>
        </div>

        {selecionada && (
          <CommemorativeDateProductsPanel
            date={selecionada}
            products={produtos.data?.products ?? []}
            total={produtos.data?.total ?? 0}
            page={page}
            isLoading={produtos.isLoading}
            error={produtos.error}
            busca={busca}
            onBuscaChange={setBusca}
            onPageChange={setPage}
          />
        )}

        {calendario.isLoading ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {MONTH_NAMES.map((m) => (
              <Skeleton key={m} className="h-40 w-full" />
            ))}
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {MONTH_NAMES.map((nome, idx) => (
              <Card key={nome} data-testid="month-card">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">{nome}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-1.5">
                  {(meses[idx] ?? []).length === 0 ? (
                    <p className="py-2 text-xs text-muted-foreground">Nenhuma data neste filtro.</p>
                  ) : (
                    (meses[idx] ?? []).map((d) => (
                      <DateChip
                        key={d.id}
                        date={d}
                        hoje={hoje}
                        selecionada={d.slug === slugSelecionado}
                        onSelect={selecionar}
                      />
                    ))
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
