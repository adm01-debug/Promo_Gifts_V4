/**
 * AdminDatasComemorativasPage — /admin/datas-comemorativas
 * Curadoria das datas comemorativas: cores da campanha (commemorative_date_colors) e produtos
 * excluídos da data (commemorative_date_exclusions). Escrita só admin (RLS is_admin_or_above).
 */
import { useMemo, useState } from 'react';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { PageSEO } from '@/components/seo/PageSEO';
import { ExclusionVariantSelect } from '@/components/admin/datas-comemorativas/ExclusionVariantSelect';
import { ProductSearchPicker } from '@/components/admin/products/ProductSearchPicker';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAuth } from '@/contexts/AuthContext';
import {
  clampMatchScore,
  useCurationColorGroups,
  useCurationDateColors,
  useCurationDates,
  useCurationExclusions,
  useCurationMutations,
} from '@/hooks/admin/useCommemorativeDateCuration';

function ErrorLine({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-destructive/30 p-3 text-sm">
      <span className="text-destructive">{text}</span>
      <Button size="sm" variant="outline" onClick={onRetry}>
        Tentar novamente
      </Button>
    </div>
  );
}

function ColorsTab({ dateId, canWrite }: { dateId: string; canWrite: boolean }) {
  const colors = useCurationDateColors(dateId);
  const groups = useCurationColorGroups();
  const { saveColor, removeColor } = useCurationMutations();
  const [groupId, setGroupId] = useState('');
  const [isPrimary, setIsPrimary] = useState(false);
  const [score, setScore] = useState('100');

  const used = useMemo(
    () => new Set((colors.data ?? []).map((c) => c.color_group_id)),
    [colors.data],
  );
  const available = (groups.data ?? []).filter((g) => !used.has(g.id));

  if (colors.isLoading) return <Skeleton className="h-32 w-full" />;
  if (colors.isError)
    return (
      <ErrorLine
        text="Não foi possível carregar as cores da data."
        onRetry={() => colors.refetch()}
      />
    );

  const list = colors.data ?? [];

  return (
    <div className="space-y-4">
      {list.length === 0 ? (
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          Nenhuma cor associada — o filtro por data não restringirá cores.
        </p>
      ) : (
        <ul className="divide-y rounded-lg border" data-testid="curation-colors-list">
          {list.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 px-3 py-2">
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="h-4 w-4 rounded-full border"
                  style={{ backgroundColor: c.color_hex ?? 'transparent' }}
                />
                <span className="text-sm font-medium">{c.color_name}</span>
                {c.is_primary && <Badge variant="secondary">Primária</Badge>}
                <span className="text-xs text-muted-foreground">afinidade {c.match_score}</span>
              </div>
              {canWrite && (
                <div className="flex items-center gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-xs"
                    disabled={saveColor.isPending}
                    onClick={() =>
                      saveColor.mutate({
                        dateId,
                        colorGroupId: c.color_group_id,
                        isPrimary: !c.is_primary,
                        matchScore: c.match_score,
                      })
                    }
                  >
                    {c.is_primary ? 'Tirar primária' : 'Tornar primária'}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Remover ${c.color_name}`}
                    disabled={removeColor.isPending}
                    onClick={() => removeColor.mutate(c.id)}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {canWrite && (
        <div className="grid max-w-2xl gap-3 rounded-lg border p-3 sm:grid-cols-[1fr_auto_6rem_auto] sm:items-end">
          <div>
            <Label className="text-xs font-semibold" htmlFor="datas-com-grupo-cor">
              Grupo de cor
            </Label>
            <Select value={groupId} onValueChange={setGroupId}>
              <SelectTrigger
                id="datas-com-grupo-cor"
                className="mt-1.5 h-9"
                aria-label="Grupo de cor"
              >
                <SelectValue placeholder="Escolha uma cor" />
              </SelectTrigger>
              <SelectContent>
                {available.map((g) => (
                  <SelectItem key={g.id} value={g.id}>
                    {g.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <Switch id="curation-primary" checked={isPrimary} onCheckedChange={setIsPrimary} />
            <Label htmlFor="curation-primary" className="text-xs">
              Primária
            </Label>
          </div>
          <div>
            <Label htmlFor="curation-score" className="text-xs font-semibold">
              Afinidade (0–100)
            </Label>
            <Input
              id="curation-score"
              type="number"
              min={0}
              max={100}
              value={score}
              onChange={(e) => setScore(e.target.value)}
              className="mt-1.5 h-9"
            />
          </div>
          <Button
            size="sm"
            className="gap-1.5"
            disabled={!groupId || saveColor.isPending}
            onClick={() =>
              saveColor.mutate(
                {
                  dateId,
                  colorGroupId: groupId,
                  isPrimary,
                  matchScore: clampMatchScore(Number(score)),
                },
                {
                  onSuccess: () => {
                    setGroupId('');
                    setIsPrimary(false);
                    setScore('100');
                  },
                },
              )
            }
          >
            {saveColor.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            Adicionar
          </Button>
        </div>
      )}
    </div>
  );
}

function ExclusionsTab({ dateId, canWrite }: { dateId: string; canWrite: boolean }) {
  const { user } = useAuth();
  const exclusions = useCurationExclusions(dateId);
  const { addExclusion, removeExclusion } = useCurationMutations();
  const [picked, setPicked] = useState<{ id: string; name: string; sku: string } | null>(null);
  const [reason, setReason] = useState('');
  const [variantId, setVariantId] = useState('');

  const excludedIds = useMemo(
    // Só o produto inteiro some da busca: com uma cor excluída, ainda dá para excluir outra.
    () =>
      new Set(
        (exclusions.data ?? []).flatMap((e) =>
          e.product_id && !e.variant_id ? [e.product_id] : [],
        ),
      ),
    [exclusions.data],
  );

  if (exclusions.isLoading) return <Skeleton className="h-32 w-full" />;
  if (exclusions.isError)
    return (
      <ErrorLine
        text="Não foi possível carregar as exclusões da data."
        onRetry={() => exclusions.refetch()}
      />
    );

  const list = exclusions.data ?? [];

  return (
    <div className="space-y-4">
      {list.length === 0 ? (
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          Nenhum produto excluído desta data.
        </p>
      ) : (
        <ul className="divide-y rounded-lg border" data-testid="curation-exclusions-list">
          {list.map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-3 px-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {e.product_name ?? (e.variant_id ? 'Variante específica' : 'Produto removido')}
                  {e.product_sku && (
                    <span className="ml-2 font-mono text-xs text-muted-foreground">
                      {e.product_sku}
                    </span>
                  )}
                </p>
                <p className="truncate text-xs text-muted-foreground">Motivo: {e.reason ?? '—'}</p>
              </div>
              {canWrite && (
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="Remover exclusão"
                  disabled={removeExclusion.isPending}
                  onClick={() => removeExclusion.mutate(e.id)}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      {canWrite && (
        <div className="max-w-xl space-y-3 rounded-lg border p-3">
          <p className="text-xs font-semibold">Excluir produto desta data</p>
          {picked ? (
            <div className="flex items-center justify-between rounded-md bg-muted px-3 py-2 text-sm">
              <span className="truncate">
                {picked.name} <span className="font-mono text-xs">{picked.sku}</span>
              </span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setPicked(null);
                  setVariantId('');
                }}
              >
                Trocar
              </Button>
            </div>
          ) : (
            <ProductSearchPicker excludeIds={excludedIds} onSelect={setPicked} />
          )}
          {picked && (
            <ExclusionVariantSelect
              productId={picked.id}
              value={variantId}
              onChange={setVariantId}
            />
          )}
          <div>
            <Label htmlFor="curation-reason" className="text-xs font-semibold">
              Motivo <span className="text-destructive">*</span>
            </Label>
            <Input
              id="curation-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="mt-1.5 h-9"
              maxLength={200}
            />
          </div>
          <Button
            size="sm"
            disabled={!picked || !reason.trim() || addExclusion.isPending}
            onClick={() =>
              picked &&
              addExclusion.mutate(
                {
                  dateId,
                  productId: picked.id,
                  variantId: variantId || null,
                  reason,
                  userId: user?.id ?? null,
                },
                {
                  onSuccess: () => {
                    setPicked(null);
                    setVariantId('');
                    setReason('');
                  },
                },
              )
            }
          >
            Excluir da data
          </Button>
        </div>
      )}
    </div>
  );
}

export default function AdminDatasComemorativasPage() {
  const { isAdmin } = useAuth();
  const dates = useCurationDates();
  const [dateId, setDateId] = useState<string | null>(null);
  const canWrite = Boolean(isAdmin);
  const selected = dateId ?? dates.data?.[0]?.id ?? null;

  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-6 px-4 py-6">
      <PageSEO title="Datas comemorativas" noIndex />
      <header className="space-y-1">
        <h1
          className="font-display text-2xl font-bold"
          data-testid="page-title-datas-comemorativas"
        >
          Datas comemorativas
        </h1>
        <p className="text-sm text-muted-foreground">
          Defina a paleta de cada campanha e tire produtos que não combinam com a data.
        </p>
      </header>

      {dates.isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : dates.isError ? (
        <ErrorLine text="Não foi possível carregar as datas." onRetry={() => dates.refetch()} />
      ) : (dates.data ?? []).length === 0 || !selected ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
          Nenhuma data comemorativa cadastrada.
        </p>
      ) : (
        <>
          <div className="max-w-sm">
            <Label className="text-xs font-semibold" htmlFor="datas-com-data-selecionada">
              Data
            </Label>
            <Select value={selected} onValueChange={setDateId}>
              <SelectTrigger
                id="datas-com-data-selecionada"
                className="mt-1.5"
                aria-label="Data comemorativa"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(dates.data ?? []).map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.name}
                    {d.date_day && d.date_month
                      ? ` (${String(d.date_day).padStart(2, '0')}/${String(d.date_month).padStart(2, '0')})`
                      : ''}
                    {d.is_active ? '' : ' — inativa'}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {!canWrite && (
            <p className="text-xs text-muted-foreground">Somente leitura: apenas admin edita.</p>
          )}

          <Tabs defaultValue="cores">
            <TabsList>
              <TabsTrigger value="cores">Cores</TabsTrigger>
              <TabsTrigger value="exclusoes">Exclusões</TabsTrigger>
            </TabsList>
            <TabsContent value="cores" className="pt-4">
              <ColorsTab dateId={selected} canWrite={canWrite} />
            </TabsContent>
            <TabsContent value="exclusoes" className="pt-4">
              <ExclusionsTab dateId={selected} canWrite={canWrite} />
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  );
}
