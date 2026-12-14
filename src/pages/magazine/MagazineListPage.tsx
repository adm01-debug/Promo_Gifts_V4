/**
 * MagazineListPage — /magazine
 * Biblioteca de revistas (Blue Premium §20/§63-A): page header + KPI strip +
 * toolbar (busca, status, ordenação, grade/lista) + cards com capa real.
 * Duplicar / excluir com Undo vivem no menu contextual de cada card.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Building2,
  Clock3,
  Copy,
  ExternalLink,
  Eye,
  LayoutGrid,
  LayoutTemplate,
  List,
  MoreHorizontal,
  Package,
  Pencil,
  Plus,
  Search,
  SortAsc,
  SortDesc,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { useAuth } from '@/contexts/AuthContext';
import { magazineService } from '@/services/magazineService';
import type { Magazine } from '@/types/magazine';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
import { PageSEO } from '@/components/seo/PageSEO';
import { cn } from '@/lib/utils';
import { logger } from '@/lib/logger';
import { Clickable } from '@/components/shared/Clickable';
import { MagazineCardThumbnail } from './components/MagazineCardThumbnail';
// FIX C12 (auditoria BD, 2026-07-12): migração one-shot do localStorage
// para o BD Gold via edge magazine-import-local. Ver hook para detalhes
// de idempotência e fallback gracioso.
import { useMagazineGoldImport } from './hooks/useMagazineGoldImport';
import { useBluePremiumTheme } from './hooks/useBluePremiumTheme';
import { MagazineStatsCards } from './components/MagazineStatsCards';
import { getTemplate } from './components/templates/TemplateRegistry';
import {
  PG_BTN,
  PG_BTN_OUTLINE_PRIMARY,
  PG_CARD,
  PG_CARD_HOVER,
  PG_ICON_BOX,
  PG_INPUT,
  PG_PAGE,
  PG_PANEL,
  PG_SELECT,
  pgPill,
  pgPillCount,
  pgStatusBadge,
  pgToggleIcon,
} from './pg';

type StatusFilter = 'all' | 'archived' | 'draft' | 'published';
type SortField = 'name' | 'updated' | 'views';
type SortDir = 'asc' | 'desc';
type ViewMode = 'grid' | 'list';
const MAGAZINES_RENDER_BATCH = 48;

const STATUS_FILTERS: { id: StatusFilter; label: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'draft', label: 'Rascunhos' },
  { id: 'published', label: 'Publicadas' },
  { id: 'archived', label: 'Arquivadas' },
];

function SortButton({
  field,
  current,
  dir,
  onClick,
  children,
}: {
  field: SortField;
  current: SortField;
  dir: SortDir;
  onClick: (f: SortField) => void;
  children: React.ReactNode;
}) {
  const active = field === current;
  return (
    <button
      type="button"
      onClick={() => onClick(field)}
      className={cn(
        'flex items-center gap-1 text-[13px] font-medium',
        active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
      )}
    >
      {children}
      {active &&
        (dir === 'asc' ? (
          <SortAsc className="h-3.5 w-3.5" />
        ) : (
          <SortDesc className="h-3.5 w-3.5" />
        ))}
    </button>
  );
}

export default function MagazineListPage() {
  useBluePremiumTheme();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [magazines, setMagazines] = useState<Magazine[]>([]);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [sortField, setSortField] = useState<SortField>('updated');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [view, setView] = useState<ViewMode>('grid');
  const [pendingDelete, setPendingDelete] = useState<Magazine | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const loadSequence = useRef(0);
  const [isCreating, setIsCreating] = useState(false);
  const [isDuplicating, setIsDuplicating] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(MAGAZINES_RENDER_BATCH);

  // FIX C12: dispara a migração 1x por usuário, em background — não bloqueia
  // a renderização da lista (que continua lendo do localStorage normalmente
  // até o próximo passo do roadmap trocar magazineService por Supabase).
  useMagazineGoldImport(user?.id);

  const refresh = async () => {
    const sequence = ++loadSequence.current;
    if (!user) {
      setMagazines([]);
      setLoadError(null);
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setLoadError(null);
    try {
      // Capas + contagem de produtos em duas etapas: a lista aparece assim que
      // as capas chegam e a contagem (só a coluna magazine_id) é enriquecida
      // depois. Antes, `list()` baixava todos os itens de todas as revistas e
      // uma conta com 2.500 revistas passava minutos em "Carregando revistas…".
      const list = await magazineService.listOverview(user.id);
      if (sequence === loadSequence.current) setMagazines(list);
    } catch {
      if (sequence === loadSequence.current) setLoadError('Não foi possível carregar as revistas.');
    } finally {
      if (sequence === loadSequence.current) setIsLoading(false);
    }
  };

  useEffect(() => {
    setMagazines([]);
    void refresh();
    return () => {
      loadSequence.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const counts = useMemo(() => {
    const c = { all: magazines.length, draft: 0, published: 0, archived: 0, views: 0 };
    for (const m of magazines) {
      c[m.status] += 1;
      c.views += m.viewCount ?? 0;
    }
    return c;
  }, [magazines]);

  const filtered = useMemo(() => {
    const normalizeSearch = (value: string) =>
      value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLocaleLowerCase('pt-BR');
    const q = normalizeSearch(query.trim());
    const out = magazines.filter((m) => {
      if (status !== 'all' && m.status !== status) return false;
      if (!q) return true;
      return (
        normalizeSearch(m.title).includes(q) ||
        normalizeSearch(m.subtitle ?? '').includes(q) ||
        normalizeSearch(m.branding?.clientName ?? '').includes(q)
      );
    });
    const dir = sortDir === 'asc' ? 1 : -1;
    return [...out].sort((a, b) => {
      switch (sortField) {
        case 'name':
          return a.title.localeCompare(b.title, 'pt-BR') * dir;
        case 'views':
          return ((a.viewCount ?? 0) - (b.viewCount ?? 0)) * dir;
        default:
          return a.updatedAt.localeCompare(b.updatedAt) * dir;
      }
    });
  }, [magazines, query, status, sortField, sortDir]);
  const visibleMagazines = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount]);

  // Contagem de produtos por card, buscada só para as revistas na tela.
  const [itemCounts, setItemCounts] = useState<Record<string, number>>({});
  const pendingCountIds = useMemo(
    () => visibleMagazines.map((m) => m.id).filter((id) => itemCounts[id] === undefined),
    [visibleMagazines, itemCounts],
  );

  useEffect(() => {
    if (pendingCountIds.length === 0) return;
    let cancelled = false;
    void magazineService
      .countItemsByMagazine(pendingCountIds)
      .then((resolvedCounts) => {
        if (cancelled) return;
        setItemCounts((prev) => {
          const next = { ...prev };
          for (const [id, count] of resolvedCounts) next[id] = count;
          for (const id of pendingCountIds) next[id] ??= 0;
          return next;
        });
      })
      .catch(() => {
        // Contagem é enriquecimento do card: a lista já está na tela.
        logger.warn('[MagazineListPage] falha ao contar produtos das revistas visíveis');
      });
    return () => {
      cancelled = true;
    };
  }, [pendingCountIds]);

  useEffect(() => {
    setVisibleCount(MAGAZINES_RENDER_BATCH);
  }, [query, sortDir, sortField, status, view]);

  const empty = magazines.length === 0;

  const handleCreate = async () => {
    if (!user || isCreating) return;
    setIsCreating(true);
    try {
      const mag = await magazineService.create({ ownerId: user.id });
      navigate(`/magazine/${mag.id}`);
    } catch {
      toast.error('Não foi possível criar a revista. Tente novamente.');
    } finally {
      setIsCreating(false);
    }
  };

  const openCard = (m: Magazine) => navigate(`/magazine/${m.id}`);

  const handleDuplicate = async (m: Magazine) => {
    if (!user || isDuplicating) return;
    setIsDuplicating(m.id);
    try {
      const copy = await magazineService.duplicate(m.id);
      if (!copy) {
        toast.error('Revista não encontrada para duplicar.');
        return;
      }
      navigate(`/magazine/${copy.id}`);
    } catch {
      toast.error('Não foi possível duplicar a revista. Tente novamente.');
    } finally {
      setIsDuplicating(null);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!pendingDelete) return;
    const backup = pendingDelete;
    setPendingDelete(null);
    setMagazines((prev) => prev.filter((m) => m.id !== backup.id));
    toast(`“${backup.title}” excluída`, {
      action: {
        label: 'Desfazer',
        onClick: async () => {
          try {
            await magazineService.restore(backup);
          } catch {
            toast.error('Não foi possível restaurar a revista. Tente novamente.');
          } finally {
            void refresh();
          }
        },
      },
    });
    try {
      await magazineService.delete(backup.id);
    } catch {
      // Reversão optimista: reinsere o card se o delete falhou
      setMagazines((prev) => [backup, ...prev]);
      toast.error('Erro ao excluir. A revista foi restaurada.');
    }
  };

  const ViewToggle = (
    <>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Vista em grade"
        aria-pressed={view === 'grid'}
        onClick={() => setView('grid')}
        className={pgToggleIcon(view === 'grid')}
      >
        <LayoutGrid className="h-4 w-4" aria-hidden />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Vista em lista"
        aria-pressed={view === 'list'}
        onClick={() => setView('list')}
        className={pgToggleIcon(view === 'list')}
      >
        <List className="h-4 w-4" aria-hidden />
      </Button>
    </>
  );

  return (
    <>
      <PageSEO
        title="Magazine — Revistas de Produtos"
        description="Monte revistas e catálogos personalizados com o nosso catálogo em minutos."
        path="/magazine"
      />
      <div className={PG_PAGE}>
        <header className="mb-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <div className={cn(PG_ICON_BOX, 'h-14 w-14 rounded-lg')}>
              <BookOpen className="h-7 w-7" aria-hidden />
            </div>
            <div className="min-w-0">
              <h1
                data-testid="page-title-magazine"
                className="font-display text-[30px] font-bold leading-[1.12] tracking-tight text-foreground"
              >
                Magazine
              </h1>
              <p className="mt-1 text-[13px] text-muted-foreground">
                Crie catálogos personalizados para clientes e compartilhe por link ou PDF.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="outline"
              size="sm"
              asChild
              className={cn(PG_BTN_OUTLINE_PRIMARY, 'h-9 rounded-md px-3 text-xs')}
              data-testid="magazine-templates-gallery-btn"
            >
              <Link to="/magazine/templates" className="link-unstyled">
                <LayoutTemplate className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                Explorar templates
              </Link>
            </Button>
            <Button
              size="sm"
              onClick={handleCreate}
              disabled={isCreating}
              className={cn(PG_BTN, 'h-9 rounded-md px-3 text-xs')}
              data-testid="magazine-create-btn"
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden />
              {isCreating ? 'Criando…' : 'Nova revista'}
            </Button>
          </div>
        </header>

        <section aria-label="Resumo das revistas" className="mb-4">
          <MagazineStatsCards counts={counts} isLoading={isLoading} />
        </section>

        {!empty && (
          <div className="mb-4 flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[240px] flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar por título, cliente ou descrição…"
                className={cn(PG_INPUT, 'h-11 pl-10')}
                aria-label="Buscar revistas"
              />
            </div>
            <div
              role="group"
              aria-label="Filtrar por status"
              className="flex flex-wrap items-center gap-2"
            >
              {STATUS_FILTERS.map((f) => {
                const active = status === f.id;
                const count = f.id === 'all' ? counts.all : counts[f.id];
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStatus(f.id)}
                    aria-pressed={active}
                    className={pgPill(active, 'h-9')}
                  >
                    {f.label}
                    <span className={pgPillCount(active)}>{count}</span>
                  </button>
                );
              })}
            </div>
            <Select value={sortField} onValueChange={(v) => setSortField(v as SortField)}>
              <SelectTrigger
                className={cn(PG_SELECT, 'h-11 w-[176px]')}
                aria-label="Ordenar revistas"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="pg-module rounded-lg border-border">
                <SelectItem value="updated">Mais recentes</SelectItem>
                <SelectItem value="name">Nome</SelectItem>
                <SelectItem value="views">Visualizações</SelectItem>
              </SelectContent>
            </Select>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Inverter ordem"
              onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
              className={pgToggleIcon(false)}
            >
              {sortDir === 'asc' ? (
                <SortAsc className="h-4 w-4" aria-hidden />
              ) : (
                <SortDesc className="h-4 w-4" aria-hidden />
              )}
            </Button>
            <div className="ml-auto flex items-center gap-1">{ViewToggle}</div>
            <span className="sr-only" aria-live="polite">
              {filtered.length} revista{filtered.length === 1 ? '' : 's'}
            </span>
          </div>
        )}

        {loadError ? (
          <div role="alert" className={cn(PG_PANEL, 'p-6')}>
            <p>{loadError}</p>
            <Button
              onClick={() => {
                void refresh();
              }}
              variant="outline"
            >
              Tentar novamente
            </Button>
          </div>
        ) : isLoading ? (
          <div role="status" className={cn(PG_PANEL, 'p-6')}>
            Carregando revistas…
          </div>
        ) : empty ? (
          <div className={cn(PG_PANEL, 'border-dashed')}>
            <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
              <div className={PG_ICON_BOX}>
                <BookOpen className="h-6 w-6" aria-hidden />
              </div>
              <h2 className="text-[17px] font-semibold text-foreground">Nenhuma revista ainda</h2>
              <p className="max-w-md text-[13px] text-muted-foreground">
                Monte sua primeira revista escolhendo produtos do catálogo, ajustando os campos
                exibidos e selecionando um dos templates de design.
              </p>
              <Button
                onClick={handleCreate}
                disabled={isCreating}
                size="sm"
                className={cn(PG_BTN, 'mt-1 h-10 rounded-md')}
              >
                <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden />{' '}
                {isCreating ? 'Criando…' : 'Criar primeira revista'}
              </Button>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div
            className={cn(
              PG_PANEL,
              'border-dashed px-6 py-12 text-center text-[13px] text-muted-foreground',
            )}
          >
            Nenhuma revista corresponde à busca.
          </div>
        ) : view === 'grid' ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {visibleMagazines.map((m) => {
              return (
                <article
                  key={m.id}
                  className={cn(PG_CARD, PG_CARD_HOVER, 'group flex flex-col overflow-hidden')}
                  data-testid={`magazine-card-${m.id}`}
                >
                  <Clickable
                    role="link"
                    aria-label={`Abrir revista ${m.title}`}
                    onClick={() => openCard(m)}
                    className="relative block focus-visible:ring-inset"
                  >
                    <MagazineCardThumbnail magazine={m} />
                    <span className={cn(pgStatusBadge(m.status), 'absolute right-2 top-2')}>
                      {m.status === 'published'
                        ? 'Publicada'
                        : m.status === 'draft'
                          ? 'Rascunho'
                          : 'Arquivada'}
                    </span>
                  </Clickable>
                  <div className="flex flex-1 flex-col gap-0 px-3.5 pb-3 pt-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p
                          className="truncate text-[14px] font-semibold leading-snug text-foreground"
                          title={m.title}
                        >
                          {m.title}
                        </p>
                        {m.branding?.clientName && (
                          <p className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
                            <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
                            <span className="truncate">{m.branding.clientName}</span>
                          </p>
                        )}
                      </div>
                    </div>
                    <p className="mt-2 flex items-center gap-1.5 text-[12px] text-muted-foreground">
                      <Package className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      {itemCounts[m.id] ?? m.items?.length ?? 0} produtos · {getTemplate(m.templateId).name}
                    </p>
                    <div className="mt-2 flex items-center gap-3">
                      <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                        <Eye className="h-3 w-3" />
                        {(m.viewCount ?? 0).toLocaleString('pt-BR')}
                      </span>
                      <span className="ml-auto flex items-center gap-1 text-[11px] text-muted-foreground">
                        <Clock3 className="h-3 w-3" />
                        {formatDistanceToNow(new Date(m.updatedAt), {
                          addSuffix: true,
                          locale: ptBR,
                        })}
                      </span>
                    </div>
                    <div className="mt-3 flex items-center gap-2">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-9 w-9 shrink-0 text-muted-foreground"
                            aria-label="Opções da revista"
                            data-testid={`magazine-menu-${m.id}`}
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-44">
                          <DropdownMenuItem onClick={() => openCard(m)}>
                            <Pencil className="mr-2 h-3.5 w-3.5" /> Editar
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handleDuplicate(m)}>
                            <Copy className="mr-2 h-3.5 w-3.5" /> Duplicar
                          </DropdownMenuItem>
                          {m.status === 'published' && m.publicToken && (
                            <DropdownMenuItem asChild>
                              <a
                                href={`/revista-publica/${m.publicToken}`}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                <ExternalLink className="mr-2 h-3.5 w-3.5" /> Ver pública
                              </a>
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            className="text-destructive focus:text-destructive"
                            onClick={() => setPendingDelete(m)}
                            data-testid={`magazine-delete-${m.id}`}
                          >
                            <Trash2 className="mr-2 h-3.5 w-3.5" /> Excluir
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                      {m.status === 'published' && m.publicToken ? (
                        <Button asChild variant="secondary" className="h-9 min-w-0 flex-1">
                          <a
                            href={`/revista-publica/${m.publicToken}`}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Abrir revista <ExternalLink className="ml-2 h-3.5 w-3.5" aria-hidden />
                          </a>
                        </Button>
                      ) : (
                        <Button
                          variant="secondary"
                          className="h-9 min-w-0 flex-1"
                          onClick={() => openCard(m)}
                        >
                          {m.status === 'draft' ? 'Continuar edição' : 'Editar revista'}
                        </Button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className={cn(PG_PANEL, 'overflow-hidden')}>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-border px-4 py-2.5 md:grid-cols-[minmax(0,1fr)_auto_auto_auto_auto] md:gap-4">
              <SortButton field="name" current={sortField} dir={sortDir} onClick={setSortField}>
                Título
              </SortButton>
              <span className="hidden w-20 text-right text-[12px] font-medium text-muted-foreground md:block">
                Status
              </span>
              <span className="hidden md:block">
                <SortButton field="views" current={sortField} dir={sortDir} onClick={setSortField}>
                  Views
                </SortButton>
              </span>
              <span className="hidden md:block">
                <SortButton
                  field="updated"
                  current={sortField}
                  dir={sortDir}
                  onClick={setSortField}
                >
                  Atualizado
                </SortButton>
              </span>
              <span className="w-8" />
            </div>
            {visibleMagazines.map((m) => (
              <div
                key={m.id}
                className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-border px-4 py-3 last:border-0 hover:bg-card-elevated md:grid-cols-[minmax(0,1fr)_auto_auto_auto_auto] md:gap-4"
                data-testid={`magazine-card-${m.id}`}
              >
                <button
                  type="button"
                  onClick={() => openCard(m)}
                  className="flex min-w-0 items-center gap-3 text-left"
                  aria-label={`Abrir ${m.title}`}
                >
                  <div
                    className={cn(
                      PG_ICON_BOX,
                      'hidden h-9 w-9 shrink-0 text-muted-foreground sm:flex',
                    )}
                  >
                    <Package className="h-4 w-4" aria-hidden />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-semibold text-foreground">{m.title}</p>
                    {m.branding?.clientName && (
                      <p className="truncate text-[12px] text-muted-foreground">
                        {m.branding.clientName}
                      </p>
                    )}
                  </div>
                </button>
                <span
                  className={cn(
                    pgStatusBadge(m.status),
                    'hidden w-20 justify-center md:inline-flex',
                  )}
                >
                  {m.status === 'published'
                    ? 'Publicada'
                    : m.status === 'draft'
                      ? 'Rascunho'
                      : 'Arquivada'}
                </span>
                <span className="hidden w-16 items-center justify-end gap-1 text-[12px] tabular-nums text-muted-foreground md:flex">
                  <Eye className="h-3 w-3" aria-hidden />
                  {(m.viewCount ?? 0).toLocaleString('pt-BR')}
                </span>
                <span className="hidden w-28 text-right text-[12px] text-muted-foreground md:block">
                  {formatDistanceToNow(new Date(m.updatedAt), { addSuffix: true, locale: ptBR })}
                </span>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-9 w-9 text-muted-foreground opacity-100 transition-opacity md:h-7 md:w-7 md:opacity-0 md:focus:opacity-100 md:group-hover:opacity-100"
                      aria-label="Opções da revista"
                    >
                      <MoreHorizontal className="h-4 w-4" aria-hidden />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-44">
                    <DropdownMenuItem onClick={() => openCard(m)}>
                      <Pencil className="mr-2 h-3.5 w-3.5" /> Editar
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleDuplicate(m)}>
                      <Copy className="mr-2 h-3.5 w-3.5" /> Duplicar
                    </DropdownMenuItem>
                    {m.status === 'published' && m.publicToken && (
                      <DropdownMenuItem asChild>
                        <a
                          href={`/revista-publica/${m.publicToken}`}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <ExternalLink className="mr-2 h-3.5 w-3.5" /> Ver pública
                        </a>
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onClick={() => setPendingDelete(m)}
                    >
                      <Trash2 className="mr-2 h-3.5 w-3.5" /> Excluir
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ))}
          </div>
        )}
        {!isLoading && !loadError && visibleCount < filtered.length && (
          <div className="flex justify-center pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => setVisibleCount((current) => current + MAGAZINES_RENDER_BATCH)}
            >
              Mostrar mais revistas ({filtered.length - visibleCount})
            </Button>
          </div>
        )}
      </div>

      <AlertDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && setPendingDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir revista?</AlertDialogTitle>
            <AlertDialogDescription>
              A revista <strong>{pendingDelete?.title}</strong> será excluída. Você pode desfazer
              essa ação por alguns segundos após confirmar.
              {pendingDelete?.status === 'published' && (
                <span className="mt-1 block text-warning">
                  Esta revista está publicada e ficará inacessível imediatamente.
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteConfirm}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              data-testid="magazine-delete-confirm"
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
