import { useMemo, useState } from 'react';
import { Layers, Search, Star, Trash2 } from 'lucide-react';
import { PageSEO } from '@/components/seo/PageSEO';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  filterGroups,
  useAddSimilarityMember,
  useRemoveSimilarityMember,
  useSetReferenceMember,
  useSimilarityGroups,
  useSimilarityMembers,
  useSimilarityProductSearch,
  useToggleSimilarityGroup,
  type SimilarityGroup,
  type SimilarityMember,
} from '@/hooks/products/useSimilarityGroups';

const ALL_FAMILIES = '__all__';

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
        <p className="mt-1 font-display text-2xl font-bold">{value}</p>
      </CardContent>
    </Card>
  );
}

function MembersDialog({ group, onClose }: { group: SimilarityGroup; onClose: () => void }) {
  const members = useSimilarityMembers(group.id);
  const remove = useRemoveSimilarityMember(group.id);
  const setReference = useSetReferenceMember(group.id);
  const add = useAddSimilarityMember(group.id);
  const [term, setTerm] = useState('');
  const [toRemove, setToRemove] = useState<SimilarityMember | null>(null);
  const search = useSimilarityProductSearch(term);
  const memberIds = new Set((members.data ?? []).map((m) => m.productId));

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-4xl" data-testid="members-dialog">
        <DialogHeader>
          <DialogTitle>{group.name}</DialogTitle>
          <DialogDescription>
            Produtos de fornecedores diferentes neste grupo aparecem como alternativas na página do
            produto. Remover ou incluir um produto atualiza essas sugestões na hora.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2 top-2.5 h-4 w-4 text-muted-foreground"
              aria-hidden
            />
            <Input
              className="pl-8"
              placeholder="Incluir produto: busque por SKU ou nome"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              data-testid="add-member-search"
            />
          </div>
          {(search.data ?? []).length > 0 && (
            <ul className="divide-y rounded-md border" data-testid="add-member-results">
              {(search.data ?? []).map((hit) => (
                <li
                  key={hit.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 text-sm"
                >
                  <span className="truncate">
                    <span className="font-mono text-xs text-muted-foreground">{hit.skuPromo}</span>{' '}
                    {hit.name}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={memberIds.has(hit.id) || add.isPending}
                    onClick={() => add.mutate(hit.id, { onSuccess: () => setTerm('') })}
                  >
                    {memberIds.has(hit.id) ? 'Já no grupo' : 'Incluir'}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {members.isLoading && <Skeleton className="h-48 w-full" data-testid="members-loading" />}
        {members.isError && (
          <div data-testid="members-error">
            <p className="text-sm">Não foi possível carregar os produtos do grupo.</p>
            <Button className="mt-2" size="sm" onClick={() => members.refetch()}>
              Tentar de novo
            </Button>
          </div>
        )}
        {members.data?.length === 0 && (
          <p className="text-sm text-muted-foreground" data-testid="members-empty">
            Este grupo não tem produtos.
          </p>
        )}
        {members.data && members.data.length > 0 && (
          <div className="max-h-96 overflow-auto">
            <Table data-testid="members-table">
              <TableHeader>
                <TableRow>
                  <TableHead>SKU</TableHead>
                  <TableHead>Produto</TableHead>
                  <TableHead>Fornecedor</TableHead>
                  <TableHead>Origem</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {members.data.map((m) => (
                  <TableRow key={m.id} data-testid="member-row">
                    <TableCell className="font-mono text-xs">{m.skuPromo ?? '—'}</TableCell>
                    <TableCell className="max-w-xs truncate">
                      {m.productName ?? '—'}{' '}
                      {m.isReference && <Badge variant="secondary">Referência</Badge>}
                    </TableCell>
                    <TableCell className="text-sm">{m.supplierName ?? '—'}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{m.matchSource}</TableCell>
                    <TableCell className="space-x-1 text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={m.isReference || setReference.isPending}
                        onClick={() => setReference.mutate(m.id)}
                        aria-label={`Marcar ${m.productName ?? 'produto'} como referência`}
                      >
                        <Star className="h-4 w-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setToRemove(m)}
                        aria-label={`Remover ${m.productName ?? 'produto'} do grupo`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        <ConfirmDialog
          open={toRemove !== null}
          onOpenChange={(open) => !open && setToRemove(null)}
          variant="destructive"
          title="Remover produto do grupo?"
          description={`${toRemove?.productName ?? 'O produto'} deixa de aparecer como alternativa dos outros produtos deste grupo. O produto em si não é apagado.`}
          confirmLabel="Remover"
          onConfirm={() => {
            if (toRemove) remove.mutate(toRemove.id);
            setToRemove(null);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

export default function AdminGruposSimilaresPage() {
  const query = useSimilarityGroups();
  const toggle = useToggleSimilarityGroup();
  const [term, setTerm] = useState('');
  const [family, setFamily] = useState(ALL_FAMILIES);
  const [open, setOpen] = useState<SimilarityGroup | null>(null);

  const families = useMemo(
    () => [...new Set((query.data?.groups ?? []).map((g) => g.materialFamily))].sort(),
    [query.data],
  );
  const visible = useMemo(
    () => filterGroups(query.data?.groups ?? [], term, family === ALL_FAMILIES ? null : family),
    [query.data, term, family],
  );

  return (
    <div className="mx-auto w-full max-w-[1920px] space-y-6 px-4 py-6">
      <PageSEO title="Grupos de similares" noIndex />

      <header className="space-y-1">
        <h1 className="flex items-center gap-2 font-display text-2xl font-bold">
          <Layers className="h-6 w-6" aria-hidden />
          Grupos de produtos similares
        </h1>
        <p className="text-sm text-muted-foreground">
          Grupos de produtos equivalentes entre fornecedores. Eles alimentam a lista de alternativas
          mostrada na página do produto. Desative um grupo errado ou ajuste os produtos dele.
        </p>
      </header>

      {query.isLoading && (
        <div className="space-y-3" data-testid="grupos-loading">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      )}

      {query.isError && (
        <Card data-testid="grupos-error">
          <CardContent className="p-6">
            <p className="font-medium">Não foi possível carregar os grupos.</p>
            <Button className="mt-4" onClick={() => query.refetch()}>
              Tentar de novo
            </Button>
          </CardContent>
        </Card>
      )}

      {query.data && (
        <>
          <div className="grid gap-3 sm:grid-cols-3" data-testid="grupos-kpis">
            <Kpi label="Grupos ativos" value={String(query.data.activeGroups)} />
            <Kpi label="Grupos desativados" value={String(query.data.inactiveGroups)} />
            <Kpi label="Produtos em grupos" value={String(query.data.totalMembers)} />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select value={family} onValueChange={setFamily}>
              <SelectTrigger className="w-56" data-testid="filter-family">
                <SelectValue placeholder="Material" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_FAMILIES}>Todos os materiais</SelectItem>
                {families.map((f) => (
                  <SelectItem key={f} value={f}>
                    {f}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              className="w-64"
              placeholder="Nome do grupo"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              data-testid="filter-search"
            />
            <span className="text-sm text-muted-foreground">
              {visible.length} de {query.data.groups.length}
            </span>
          </div>

          {visible.length === 0 ? (
            <Card data-testid="grupos-empty">
              <CardContent className="p-6 text-sm text-muted-foreground">
                Nenhum grupo com esses filtros.
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="p-0">
                <Table data-testid="grupos-table">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Grupo</TableHead>
                      <TableHead>Material</TableHead>
                      <TableHead>Faixa</TableHead>
                      <TableHead className="text-right">Produtos</TableHead>
                      <TableHead>Ativo</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visible.map((g) => (
                      <TableRow key={g.id} data-testid="grupo-row">
                        <TableCell className="max-w-md truncate font-medium">{g.name}</TableCell>
                        <TableCell className="text-sm">{g.materialFamily}</TableCell>
                        <TableCell className="text-sm">{g.capacityBand}</TableCell>
                        <TableCell className="text-right tabular-nums">{g.memberCount}</TableCell>
                        <TableCell>
                          <Switch
                            checked={g.isActive}
                            disabled={toggle.isPending}
                            onCheckedChange={(v) => toggle.mutate({ groupId: g.id, isActive: v })}
                            aria-label={`Ativar grupo ${g.name}`}
                          />
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setOpen(g)}
                            data-testid="grupo-members-button"
                          >
                            Produtos
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </>
      )}

      {open && <MembersDialog group={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
