import { useState } from 'react';
import { toast } from 'sonner';
import { AlertCircle, Leaf, Loader2, RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/contexts/AuthContext';
import {
  useBackfillEcoLinks,
  useEcoMaterials,
  useSetEcoMaterial,
  useUpdateEcoMaterialNotes,
  type EcoMaterialRow,
} from '@/hooks/admin/useEcoMaterialConfig';
import { sanitizeError } from '@/lib/security/sanitize-error';

function EcoNotesInput({
  row,
  disabled,
  onSave,
}: {
  row: EcoMaterialRow;
  disabled: boolean;
  onSave: (materialId: string, notes: string | null) => void;
}) {
  const [value, setValue] = useState(row.notes ?? '');
  return (
    <Input
      value={value}
      disabled={disabled}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => {
        const next = value.trim() === '' ? null : value.trim();
        if (next !== (row.notes ?? null)) onSave(row.materialId, next);
      }}
      placeholder="Observação (opcional)"
      aria-label={`Observação de ${row.name}`}
      className="h-8 max-w-xs text-sm"
      data-testid="eco-notes"
    />
  );
}

export function EcoMaterialsManager() {
  const { isAdmin } = useAuth();
  const { data, isLoading, isError, refetch } = useEcoMaterials();
  const setEco = useSetEcoMaterial();
  const saveNotes = useUpdateEcoMaterialNotes();
  const backfill = useBackfillEcoLinks();
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleToggle = async (row: EcoMaterialRow, isEco: boolean) => {
    setBusyId(row.materialId);
    try {
      await setEco.mutateAsync({ materialId: row.materialId, materialName: row.name, isEco });
      toast.success(
        isEco ? `${row.name} agora é ecológico` : `${row.name} deixou de ser ecológico`,
        {
          description: isEco
            ? 'Produtos que receberem este material entram em Ecologia. Use "Reaplicar vínculos" para os que já têm.'
            : 'Vínculos já criados nos produtos não são removidos.',
        },
      );
    } catch (err) {
      toast.error('Não foi possível atualizar o material', { description: sanitizeError(err) });
    } finally {
      setBusyId(null);
    }
  };

  const handleNotes = async (materialId: string, notes: string | null) => {
    try {
      await saveNotes.mutateAsync({ materialId, notes });
    } catch (err) {
      toast.error('Não foi possível salvar a observação', { description: sanitizeError(err) });
    }
  };

  const handleBackfill = async () => {
    try {
      const res = await backfill.mutateAsync();
      toast.success('Vínculos reaplicados', {
        description: `${res.produtosProcessados} produtos com material ecológico; ${res.linksCategoriaCriados} novos na categoria Ecologia e ${res.linksDataCriados} novos no Dia do Meio Ambiente.`,
      });
    } catch (err) {
      toast.error('Não foi possível reaplicar os vínculos', { description: sanitizeError(err) });
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-2" data-testid="eco-materials-loading">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <div
        className="flex items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
        data-testid="eco-materials-error"
      >
        <span className="flex items-center gap-2">
          <AlertCircle className="h-4 w-4" />
          Não foi possível carregar os materiais.
        </span>
        <Button variant="outline" size="sm" onClick={() => refetch()}>
          Tentar de novo
        </Button>
      </div>
    );
  }

  const rows = data ?? [];
  const ecoCount = rows.filter((r) => r.isEco).length;

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Leaf className="h-5 w-5 text-primary" />
            Materiais ecológicos
          </CardTitle>
          <CardDescription>
            Produto que recebe um destes materiais entra sozinho na categoria Ecologia e na data Dia
            do Meio Ambiente. {ecoCount} de {rows.length} materiais marcados.
          </CardDescription>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="gap-2"
          disabled={!isAdmin || backfill.isPending}
          onClick={handleBackfill}
          data-testid="eco-backfill"
        >
          {backfill.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="h-4 w-4" />
          )}
          Reaplicar vínculos aos produtos
        </Button>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <div
            className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground"
            data-testid="eco-materials-empty"
          >
            Nenhum material cadastrado.
          </div>
        ) : (
          <ul className="divide-y rounded-lg border" data-testid="eco-materials-list">
            {rows.map((row) => (
              <li
                key={row.materialId}
                className="flex flex-wrap items-center justify-between gap-3 px-3 py-2"
                data-testid="eco-material-row"
              >
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium">{row.name}</span>
                  {row.isEco && <Badge variant="secondary">Ecológico</Badge>}
                </div>
                <div className="flex items-center gap-3">
                  {row.isEco && (
                    <EcoNotesInput row={row} disabled={!isAdmin} onSave={handleNotes} />
                  )}
                  <Switch
                    checked={row.isEco}
                    disabled={!isAdmin || busyId === row.materialId}
                    onCheckedChange={(v) => handleToggle(row, v)}
                    aria-label={`Ecológico: ${row.name}`}
                    data-testid="eco-switch"
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
        {!isAdmin && (
          <p className="mt-3 text-xs text-muted-foreground">
            Somente administradores podem alterar esta lista.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
