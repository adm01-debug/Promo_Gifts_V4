/**
 * Admin: kits em destaque (vitrine do Kit Maker e aba "Sugeridos").
 */
import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Loader2,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  Wrench,
} from 'lucide-react';
import { toast } from 'sonner';
import { kitCoverOptions } from '@/components/admin/kit-templates/KitTemplateCoverPicker';
import {
  emptyKitTemplateForm,
  KitTemplateEditorDialog,
  type KitTemplateForm,
} from '@/components/admin/kit-templates/KitTemplateEditorDialog';
import { BLANK_SOURCE } from '@/components/admin/kit-templates/KitTemplateSourcePicker';
import { KitQuantityDiscountsPanel } from '@/components/admin/kit-discounts/KitQuantityDiscountsPanel';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/contexts/AuthContext';
import { useKitSourceKits } from '@/hooks/admin/useKitSourceKits';
import { buildTemplateContent } from '@/lib/kit-builder/template-showcase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { PageSEO } from '@/components/seo/PageSEO';
import { useAdminKitTemplates } from '@/hooks/admin';
import type { KitTemplateRow } from '@/hooks/kit-builder';
import { formatCurrency } from '@/lib/kit-builder';
import { cn } from '@/lib/utils';
import { getKitTemplateIcon } from '@/components/kit-library/kit-template-icons';

const hasContent = (t: KitTemplateRow) => Boolean(t.box_data || t.items_data?.length);

export default function KitTemplatesAdminPage() {
  const { templates, isLoading, upsert, isUpserting, remove, toggleActive, canReorder, saveOrder } =
    useAdminKitTemplates();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, isAdmin } = useAuth();
  const [editing, setEditing] = useState<KitTemplateForm | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  // Só quem o banco deixa gravar vê a aba de desconto.
  const showDiscounts = isAdmin && searchParams.get('aba') === 'desconto';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter(
      (t) => t.name.toLowerCase().includes(q) || t.category.toLowerCase().includes(q),
    );
  }, [templates, search]);

  const sourceKits = useKitSourceKits(!!editing && !editing.id);
  const categories = [...new Set(templates.map((t) => t.category))].sort();
  const editedRow = templates.find((t) => t.id === editing?.id);
  const coverOptions = kitCoverOptions(
    editing?.content?.box_data ?? editedRow?.box_data,
    editing?.content?.items_data ?? editedRow?.items_data,
  );

  const openCreate = () => setEditing({ ...emptyKitTemplateForm });
  const openEdit = (t: KitTemplateRow) =>
    setEditing({
      id: t.id,
      name: t.name,
      description: t.description ?? '',
      category: t.category,
      color: t.color,
      icon: t.icon,
      tag: t.tag ?? '',
      total_price: Number(t.total_price),
      is_active: t.is_active,
      cover_image_url: t.cover_image_url ?? '',
      source: BLANK_SOURCE,
    });

  const applySource = (source: string) => {
    const [kind, id] = source.split(':');
    const origin =
      kind === 'kit'
        ? sourceKits.data?.find((k) => k.id === id)
        : templates.find((t) => t.id === id);
    if (!origin) {
      setEditing({ ...emptyKitTemplateForm });
      return;
    }
    const content = buildTemplateContent(origin);
    if (!content) {
      toast.error('Este kit está incompleto e não pode virar destaque.');
      return;
    }
    setEditing({
      ...emptyKitTemplateForm,
      source,
      is_active: true,
      name: kind === 'tpl' ? `${origin.name ?? 'Kit'} (cópia)` : (origin.name ?? ''),
      description: origin.description ?? '',
      color: origin.color ?? emptyKitTemplateForm.color,
      icon: origin.icon ?? emptyKitTemplateForm.icon,
      tag: origin.tag ?? '',
      category: 'category' in origin ? String(origin.category) : emptyKitTemplateForm.category,
      total_price: content.total_price,
      content: { ...content, volume_usage_percent: Number(origin.volume_usage_percent ?? 0) },
    });
  };

  const move = (index: number, offset: -1 | 1) => {
    const ids = templates.map((t) => t.id);
    const [moved] = ids.splice(index, 1);
    if (!moved || !user) return;
    ids.splice(index + offset, 0, moved);
    saveOrder({ ids, userId: user.id });
  };

  const handleSave = async (openBuilder = false) => {
    if (!editing) return;
    const id = await upsert({
      id: editing.id,
      name: editing.name,
      description: editing.description || null,
      category: editing.category || 'Geral',
      color: editing.color,
      icon: editing.icon,
      tag: editing.tag || null,
      total_price: Number(editing.total_price) || 0,
      is_active: editing.is_active,
      cover_image_url: editing.cover_image_url.trim() || null,
      ...(editing.id ? {} : (editing.content ?? { items_data: [], personalization_data: {} })),
    });
    setEditing(null);
    if (openBuilder) navigate(`/montar-kit?template=${id}`);
  };

  return (
    <>
      <PageSEO
        title="Kits em destaque"
        description="Gestão dos kits em destaque do Kit Maker."
        path="/admin/kit-templates"
        noIndex
      />
      <div className="mx-auto w-full max-w-[1920px] animate-fade-in space-y-3 px-3 py-3 pb-24 sm:space-y-4 sm:px-4 sm:py-4 md:pb-6 lg:px-6 xl:px-8">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1
              data-testid="page-title-kit-templates"
              className="flex items-center gap-2 font-display text-3xl font-bold tracking-tight"
            >
              <Sparkles className="h-7 w-7 text-primary" /> Kits em destaque
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Os kits ativos aparecem, nesta ordem, na vitrine do Kit Maker e em "Sugeridos".
            </p>
          </div>
          {!showDiscounts && (
            <Button onClick={openCreate} className="gap-2">
              <Plus className="h-4 w-4" /> Novo destaque
            </Button>
          )}
        </div>

        {isAdmin && (
          <Tabs
            value={showDiscounts ? 'desconto' : 'destaques'}
            onValueChange={(value) =>
              setSearchParams(value === 'desconto' ? { aba: value } : {}, { replace: true })
            }
          >
            <TabsList>
              <TabsTrigger value="destaques">Destaques</TabsTrigger>
              <TabsTrigger value="desconto">Desconto por quantidade</TabsTrigger>
            </TabsList>
          </Tabs>
        )}
        {showDiscounts && <KitQuantityDiscountsPanel />}

        {!showDiscounts && (
          <>
            <Input
              aria-label="Buscar destaque"
              placeholder="Buscar por nome ou categoria…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="max-w-md"
            />

            {isLoading ? (
              <div className="flex justify-center py-16">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
              </div>
            ) : filtered.length === 0 ? (
              <Card>
                <CardContent className="py-16 text-center text-muted-foreground">
                  {search
                    ? 'Nenhum kit em destaque encontrado.'
                    : 'Nenhum kit em destaque cadastrado.'}
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filtered.map((t, index) => {
                  const Icon = getKitTemplateIcon(t.icon);
                  return (
                    <Card
                      key={t.id}
                      className={cn('overflow-hidden', !t.is_active && 'opacity-60')}
                    >
                      <div className="h-1.5 w-full" style={{ background: t.color }} />
                      <CardContent className="space-y-3 p-4">
                        {t.cover_image_url && (
                          <img
                            src={t.cover_image_url}
                            alt={`Capa de ${t.name}`}
                            className="h-32 w-full rounded-md object-cover"
                            loading="lazy"
                          />
                        )}
                        {!hasContent(t) && (
                          <p role="status" className="text-xs text-warning">
                            Sem itens: não aparece para os vendedores.
                          </p>
                        )}
                        <div className="flex items-start gap-3">
                          <div
                            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border"
                            style={{
                              background: `${t.color}1A`,
                              borderColor: `${t.color}40`,
                              color: t.color,
                            }}
                          >
                            <Icon className="h-6 w-6" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="truncate font-display font-semibold">{t.name}</h3>
                              <Badge variant="outline" className="text-[10px]">
                                {t.category}
                              </Badge>
                            </div>
                            {t.description && (
                              <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                                {t.description}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center justify-between border-t border-border/40 pt-2">
                          <div>
                            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                              Total
                            </p>
                            <p className="text-lg font-bold text-primary">
                              {formatCurrency(Number(t.total_price))}
                            </p>
                            <p className="text-[10px] text-muted-foreground">
                              {t.usage_count} uso(s)
                            </p>
                          </div>
                          <div className="flex items-center gap-1">
                            {isAdmin && !search.trim() && (
                              <>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  disabled={!canReorder || index === 0}
                                  onClick={() => move(index, -1)}
                                  aria-label={`Subir ${t.name}`}
                                >
                                  <ChevronUp className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  disabled={!canReorder || index === filtered.length - 1}
                                  onClick={() => move(index, 1)}
                                  aria-label={`Descer ${t.name}`}
                                >
                                  <ChevronDown className="h-4 w-4" />
                                </Button>
                              </>
                            )}
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => navigate(`/montar-kit?template=${t.id}`)}
                              aria-label={`Montar itens de ${t.name}`}
                            >
                              <Wrench className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => toggleActive({ id: t.id, isActive: !t.is_active })}
                              aria-label={t.is_active ? 'Desativar' : 'Ativar'}
                            >
                              {t.is_active ? (
                                <Eye className="h-4 w-4" />
                              ) : (
                                <EyeOff className="h-4 w-4" />
                              )}
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => openEdit(t)}
                              aria-label="Editar"
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-destructive hover:text-destructive"
                              onClick={() => setDeleteId(t.id)}
                              aria-label="Excluir"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </>
        )}

        {editing && (
          <KitTemplateEditorDialog
            editing={editing}
            setEditing={setEditing}
            categories={categories}
            coverOptions={coverOptions}
            kitSources={(sourceKits.data ?? []).map((k) => ({
              value: `kit:${k.id}`,
              label: k.name || 'Kit sem nome',
            }))}
            templateSources={templates
              .filter(hasContent)
              .map((t) => ({ value: `tpl:${t.id}`, label: t.name }))}
            sourceError={sourceKits.isError}
            onSourceChange={applySource}
            isSaving={isUpserting}
            onSave={(openBuilder) => {
              handleSave(openBuilder).catch(() => undefined);
            }}
          />
        )}

        {/* Delete */}
        <ConfirmDialog
          open={!!deleteId}
          onOpenChange={(o) => !o && setDeleteId(null)}
          variant="destructive"
          title="Excluir template?"
          description="Esta ação remove o template para todos os vendedores."
          confirmLabel="Excluir"
          cancelLabel="Cancelar"
          onConfirm={async () => {
            if (deleteId) {
              await remove(deleteId);
              setDeleteId(null);
            }
          }}
          testId="kit-templates-admin-delete-dialog"
        />
      </div>
    </>
  );
}
