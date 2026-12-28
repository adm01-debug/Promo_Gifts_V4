import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { untypedFrom } from '@/lib/supabase-untyped';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Image, Download, Trash2, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { toast } from 'sonner';
import { PageSEO } from '@/components/seo/PageSEO';
import { useDebounce } from '@/hooks/common';
import { MockupHistorySkeleton } from '@/components/loading/ModernSkeletons';
import {
  historyPeriodStart,
  MockupHistoryFilters,
  type HistoryPeriod,
} from '@/pages/mockups/MockupHistoryFilters';
import { MockupHistoryPreview } from '@/pages/mockups/MockupHistoryPreview';
import { DiagnosticProfiler } from '@/components/dev/DiagnosticProfiler';
import { deleteMockupFromDb, resolveMockupFieldUrl } from '@/hooks/mockup/mockupGenerationService';
import { restoreMockupFromDb } from '@/hooks/mockup/mockupTrash';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

// Remove caracteres que alteram a semântica de .or()/.ilike() do PostgREST: % _ \ ( ) , * "
// O ponto fica (SKU como 94297-7.1); com ele o padrão vai entre aspas.
const sanitizeSearchTerm = (raw: string) => raw.replace(/[%_\\(),*"]/g, '').trim();
const ilikeAny = (term: string) => (term.includes('.') ? `"%${term}%"` : `%${term}%`);

const annotationTexts = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.flatMap((note) => (typeof note?.text === 'string' && note.text ? [note.text] : []))
    : [];

// Um literal só: com `string` o supabase-js perde o tipo das linhas.
const HISTORY_LIST_COLUMNS =
  'id, product_name, product_sku, technique_name, client_name, area_name, mockup_url, layout_url, created_at, cfg_client_name:area_config->>clientName, cfg_logo_width:area_config->logoWidth, cfg_logo_height:area_config->logoHeight, cfg_colors_count:area_config->colorsCount, cfg_annotations:area_config->annotations';

interface GeneratedMockup {
  id: string;
  product_name: string | null;
  product_sku: string | null;
  client_name: string | null;
  technique_name: string | null;
  location_name: string | null;
  colors_count: number | null;
  logo_width_cm: number | null;
  logo_height_cm: number | null;
  mockup_url: string | null;
  layout_url: string | null;
  annotations: string[];
  created_at: string;
}

export default function MockupHistoryPage() {
  const { user } = useAuth();
  const userId = user?.id;
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 400);
  const [client, setClient] = useState('');
  const debouncedClient = useDebounce(client, 400);
  const [period, setPeriod] = useState<HistoryPeriod>('all');
  const [preview, setPreview] = useState<GeneratedMockup | null>(null);
  const [view, setView] = useState<'active' | 'trash'>('active');
  const isTrash = view === 'trash';
  const pageSize = 20;

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['mockup-history', userId, page, debouncedSearch, debouncedClient, period, view],
    queryFn: async () => {
      if (!userId) return { mockups: [], totalCount: 0 };
      // `deleted_at` ainda não está nos types gerados: untypedFrom permite filtrar a lixeira (L1164).
      const base = untypedFrom('generated_mockups').select(HISTORY_LIST_COLUMNS, {
        count: 'exact',
      });
      const scoped = isTrash ? base.not('deleted_at', 'is', null) : base.is('deleted_at', null);
      let query = scoped
        .eq('user_id', userId)
        .order(isTrash ? 'deleted_at' : 'created_at', { ascending: false })
        .range((page - 1) * pageSize, page * pageSize - 1);

      const term = sanitizeSearchTerm(debouncedSearch);
      if (term) {
        query = query.or(
          ['product_name', 'product_sku', 'technique_name']
            .map((column) => `${column}.ilike.${ilikeAny(term)}`)
            .join(','),
        );
      }

      // Registros antigos só têm o nome do cliente dentro de area_config.
      const clientTerm = sanitizeSearchTerm(debouncedClient);
      if (clientTerm) {
        query = query.or(
          `client_name.ilike.${ilikeAny(clientTerm)},area_config->>clientName.ilike.${ilikeAny(clientTerm)}`,
        );
      }
      const since = historyPeriodStart(period);
      if (since) query = query.gte('created_at', since);

      const { data: queryData, error, count } = await query;
      if (error) throw error;
      // Os campos `cfg_*` vêm de dentro do area_config, sem baixar o JSON inteiro.
      // P0 #5: bucket mockup-assets privado — mockup_url guardado pode ser URL
      // pública legada ou já assinada (expirável); sempre re-assina na leitura.
      const mockups = await Promise.all(
        (queryData ?? []).map(async (row) => {
          const [mockupUrl, layoutUrl] = await Promise.all([
            resolveMockupFieldUrl(row.mockup_url),
            resolveMockupFieldUrl(row.layout_url),
          ]);
          return {
            ...row,
            mockup_url: mockupUrl ?? row.mockup_url,
            client_name: row.client_name ?? row.cfg_client_name ?? null,
            location_name: row.area_name ?? null,
            logo_width_cm: row.cfg_logo_width ?? null,
            logo_height_cm: row.cfg_logo_height ?? null,
            colors_count: row.cfg_colors_count ?? null,
            layout_url: layoutUrl,
            annotations: annotationTexts(row.cfg_annotations),
          } as unknown as GeneratedMockup;
        }),
      );
      return { mockups, totalCount: count || 0 };
    },
    enabled: !!userId,
    staleTime: 1000 * 60 * 5, // 5 minutos
  });

  const hasFilters = !!(search || client || period !== 'all');

  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  // Tirar o último item da última página não pode deixar `page` acima do novo
  // total (tabela vazia e paginador oculto). Volta para a última página válida;
  // se ela mudou, a nova queryKey já refaz a busca.
  const refreshAfterRemoval = () => {
    const nextTotalPages = Math.max(
      1,
      Math.ceil(Math.max(0, (data?.totalCount ?? 0) - 1) / pageSize),
    );
    const nextPage = Math.min(page, nextTotalPages);
    // Outras páginas e filtros em cache ainda têm o item e a contagem antiga.
    queryClient.removeQueries({ queryKey: ['mockup-history'], type: 'inactive' });
    if (nextPage !== page) setPage(nextPage);
    else refetch();
  };

  const handleRestore = async (id: string) => {
    if (!userId) {
      toast.error('Sessão expirada. Entre novamente para restaurar o mockup.');
      return;
    }
    setRestoringId(id);
    try {
      await restoreMockupFromDb(id, userId);
      toast.success('Mockup restaurado');
      refreshAfterRemoval();
    } catch {
      toast.error('Erro ao restaurar mockup');
    } finally {
      setRestoringId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDeleteId) return;
    if (!userId) {
      // Sessão caiu com o diálogo aberto: avisar e fechar em vez de falhar em silêncio.
      toast.error('Sessão expirada. Entre novamente para excluir o mockup.');
      setPendingDeleteId(null);
      return;
    }
    setIsDeleting(true);
    try {
      await deleteMockupFromDb(pendingDeleteId, userId);
      toast.success('Mockup movido para a lixeira');
      refreshAfterRemoval();
    } catch {
      toast.error('Erro ao remover mockup');
    } finally {
      setIsDeleting(false);
      setPendingDeleteId(null);
    }
  };

  const totalPages = Math.ceil((data?.totalCount || 0) / pageSize);

  return (
    <DiagnosticProfiler id="MockupHistory">
      <div className="mx-auto w-full max-w-[1920px] animate-fade-in space-y-3 px-3 py-3 pb-24 sm:space-y-4 sm:px-4 sm:py-4 md:pb-6 lg:px-6 xl:px-8">
        <PageSEO
          title="Histórico de Mockups"
          description="Visualize todos os mockups gerados anteriormente."
          path="/mockup-historico"
          noIndex
        />
        <div>
          <h1
            data-testid="page-title-mockup-historico"
            className="flex items-center gap-2 font-display text-2xl font-bold text-foreground"
          >
            <Image className="h-6 w-6" />
            Histórico de Mockups
          </h1>
          <p className="text-muted-foreground">Todos os mockups gerados por você</p>
        </div>

        <Tabs
          value={view}
          onValueChange={(value) => {
            setView(value === 'trash' ? 'trash' : 'active');
            setPage(1);
          }}
        >
          <TabsList>
            <TabsTrigger value="active">Ativos</TabsTrigger>
            <TabsTrigger value="trash">Lixeira</TabsTrigger>
          </TabsList>
        </Tabs>

        <MockupHistoryFilters
          search={search}
          onSearchChange={(value) => {
            setSearch(value);
            setPage(1);
          }}
          client={client}
          onClientChange={(value) => {
            setClient(value);
            setPage(1);
          }}
          period={period}
          onPeriodChange={(value) => {
            setPeriod(value);
            setPage(1);
          }}
        />

        {/* Stats */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Card>
            <CardContent className="pt-6 text-center">
              <p className="text-3xl font-bold text-primary">{data?.totalCount || 0}</p>
              <p className="text-sm text-muted-foreground">
                {isTrash ? 'Mockups na lixeira' : 'Total de Mockups'}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Table */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{isTrash ? 'Lixeira' : 'Mockups Gerados'}</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Preview</TableHead>
                  <TableHead>Produto</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Técnica</TableHead>
                  <TableHead>Posição</TableHead>
                  <TableHead>Dimensões</TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead>Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={8} className="py-8">
                      <MockupHistorySkeleton count={5} />
                    </TableCell>
                  </TableRow>
                ) : isError ? (
                  <TableRow>
                    <TableCell colSpan={8} className="py-8 text-center text-destructive">
                      Não foi possível carregar os mockups.{' '}
                      <Button variant="link" className="h-auto p-0" onClick={() => refetch()}>
                        Tentar novamente
                      </Button>
                    </TableCell>
                  </TableRow>
                ) : !data?.mockups.length ? (
                  <TableRow>
                    <TableCell colSpan={8} className="py-8 text-center text-muted-foreground">
                      {hasFilters
                        ? 'Nenhum mockup com esses filtros'
                        : isTrash
                          ? 'A lixeira está vazia'
                          : 'Nenhum mockup gerado ainda'}
                    </TableCell>
                  </TableRow>
                ) : (
                  data.mockups.map((m) => (
                    <TableRow key={m.id} data-testid="mockup-history-item">
                      <TableCell>
                        {m.mockup_url ? (
                          <button
                            type="button"
                            aria-label={`Ampliar mockup de ${m.product_name || 'produto'}`}
                            className="block rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            onClick={() => setPreview(m)}
                          >
                            <img
                              src={m.mockup_url}
                              alt="Mockup"
                              className="h-12 w-12 rounded border object-cover"
                              loading="lazy"
                              data-testid="mockup-history-preview"
                            />
                          </button>
                        ) : (
                          <div className="flex h-12 w-12 items-center justify-center rounded bg-muted">
                            <Image className="h-5 w-5 text-muted-foreground" />
                          </div>
                        )}
                        {m.layout_url && <Badge variant="outline">Ficha</Badge>}
                      </TableCell>
                      <TableCell>
                        <div>
                          <p
                            className="text-sm font-medium"
                            data-testid="mockup-history-product-name"
                          >
                            {m.product_name || '—'}
                          </p>
                          {m.product_sku && (
                            <p className="font-mono text-xs text-muted-foreground">
                              {m.product_sku}
                            </p>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm" data-testid="mockup-history-client-name">
                        {m.client_name || '—'}
                      </TableCell>
                      <TableCell>
                        {m.technique_name ? (
                          <Badge variant="secondary">{m.technique_name}</Badge>
                        ) : (
                          '—'
                        )}
                      </TableCell>
                      <TableCell className="text-sm">{m.location_name || '—'}</TableCell>
                      <TableCell className="font-mono text-sm">
                        {m.logo_width_cm && m.logo_height_cm
                          ? `${m.logo_width_cm}×${m.logo_height_cm}cm`
                          : '—'}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm">
                        {format(new Date(m.created_at), 'dd/MM/yy HH:mm', { locale: ptBR })}
                      </TableCell>
                      <TableCell>
                        {isTrash ? (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={restoringId !== null}
                            onClick={() => {
                              handleRestore(m.id).catch(() => undefined);
                            }}
                            data-testid="mockup-history-restore-btn"
                          >
                            <RotateCcw className="mr-1 h-4 w-4" />
                            Restaurar
                          </Button>
                        ) : (
                          <div className="flex gap-1">
                            {m.mockup_url && (
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label="Download"
                                onClick={() => m.mockup_url && window.open(m.mockup_url, '_blank')}
                                data-testid="mockup-history-download-btn"
                              >
                                <Download className="h-4 w-4" />
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label="Excluir"
                              onClick={() => setPendingDeleteId(m.id)}
                              className="text-destructive hover:text-destructive"
                              data-testid="mockup-history-delete-btn"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>

            {totalPages > 1 && (
              <div className="mt-4 flex items-center justify-between">
                <p className="text-sm text-muted-foreground">
                  Página {page} de {totalPages}
                </p>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    aria-label="Página anterior"
                    onClick={() => setPage((p) => p - 1)}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    aria-label="Próxima página"
                    onClick={() => setPage((p) => p + 1)}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
        {preview && <MockupHistoryPreview mockup={preview} onClose={() => setPreview(null)} />}
        <AlertDialog
          open={pendingDeleteId !== null}
          onOpenChange={(open) => {
            if (!open && !isDeleting) setPendingDeleteId(null);
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Excluir mockup?</AlertDialogTitle>
              <AlertDialogDescription>
                O mockup vai para a lixeira e pode ser restaurado depois.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={isDeleting}>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                disabled={isDeleting}
                onClick={(e) => {
                  e.preventDefault();
                  void handleConfirmDelete();
                }}
              >
                Excluir
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </DiagnosticProfiler>
  );
}
