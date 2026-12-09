import { useState } from 'react';
import { AlertTriangle, Pencil, Plus, RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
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
  useActiveTagOptions,
  useAutoTagRules,
  useSaveAutoTagRule,
  useToggleAutoTagRule,
  type RulePayload,
} from '@/hooks/admin/useAutoTagRules';
import { useReapplyTags } from '@/hooks/admin/useReapplyTags';
import { AutoTagRuleDialog } from './AutoTagRuleDialog';
import {
  RULE_TYPE_LABEL,
  describeCondition,
  isEngineRuleType,
  type AutoTagRuleRow,
} from './autoTagRuleModel';

export function AutoTagRulesManager() {
  const rulesQuery = useAutoTagRules();
  const tagsQuery = useActiveTagOptions();
  const save = useSaveAutoTagRule();
  const toggle = useToggleAutoTagRule();
  const reapply = useReapplyTags();

  const [editing, setEditing] = useState<AutoTagRuleRow | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const openNew = () => {
    setEditing(null);
    setDialogOpen(true);
  };
  const openEdit = (rule: AutoTagRuleRow) => {
    setEditing(rule);
    setDialogOpen(true);
  };
  const closeDialog = () => setDialogOpen(false);

  const handleSave = (payload: RulePayload, id?: string) => {
    save.mutate({ id, payload }, { onSuccess: closeDialog });
  };

  const tagName = (slug: string) => tagsQuery.data?.find((t) => t.slug === slug)?.name ?? slug;
  const rules = rulesQuery.data ?? [];
  const tagSlugs = new Set((tagsQuery.data ?? []).map((t) => t.slug));

  return (
    <div className="space-y-4" data-testid="auto-tag-rules-manager">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Regras que colocam tags nos produtos sozinhas (material, palavra no nome, faixa de preço,
          estoque…). Produtos novos sem nenhuma tag são processados automaticamente a cada 30
          minutos; use o botão ao lado depois de mudar uma regra para aplicá-la ao catálogo todo.
        </p>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => setConfirmOpen(true)}
            disabled={reapply.isRunning}
            data-testid="reapply-tags-button"
          >
            <RefreshCw className={`mr-2 h-4 w-4 ${reapply.isRunning ? 'animate-spin' : ''}`} />
            Reaplicar tags a todos os produtos
          </Button>
          <Button onClick={openNew} data-testid="new-rule-button">
            <Plus className="mr-2 h-4 w-4" />
            Nova regra
          </Button>
        </div>
      </div>

      {(reapply.progress || reapply.error) && (
        <Card data-testid="reapply-progress">
          <CardContent className="p-4 text-sm">
            {reapply.error ? (
              <p className="text-destructive" role="alert">
                {reapply.error}
              </p>
            ) : (
              <p>
                {reapply.isRunning ? 'Aplicando… ' : 'Concluído. '}
                {reapply.progress?.processed ?? 0} produtos processados /{' '}
                {reapply.progress?.tagsAdded ?? 0} tags adicionadas /{' '}
                {reapply.progress?.errors ?? 0} erros
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {rulesQuery.isLoading && (
        <div className="space-y-2" data-testid="auto-tag-rules-loading">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
      )}

      {rulesQuery.isError && (
        <Card data-testid="auto-tag-rules-error">
          <CardContent className="p-6">
            <p className="font-medium">Não foi possível carregar a lista de regras.</p>
            <Button className="mt-4" onClick={() => rulesQuery.refetch()}>
              Tentar de novo
            </Button>
          </CardContent>
        </Card>
      )}

      {rulesQuery.data && rules.length === 0 && (
        <Card data-testid="auto-tag-rules-empty">
          <CardContent className="p-6 text-sm text-muted-foreground">
            Nenhuma regra cadastrada ainda.
          </CardContent>
        </Card>
      )}

      {rules.length > 0 && (
        <Card>
          <CardContent className="p-0">
            <Table data-testid="auto-tag-rules-table">
              <TableHeader>
                <TableRow>
                  <TableHead>Prior.</TableHead>
                  <TableHead>Regra</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Condição</TableHead>
                  <TableHead>Tag</TableHead>
                  <TableHead>Ativa</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rules.map((rule) => {
                  const engineType = isEngineRuleType(rule.rule_type) ? rule.rule_type : null;
                  return (
                    <TableRow key={rule.id} data-testid="auto-tag-rule-row">
                      <TableCell className="tabular-nums">{rule.priority ?? '—'}</TableCell>
                      <TableCell className="font-medium">{rule.rule_name}</TableCell>
                      <TableCell>
                        {engineType ? (
                          RULE_TYPE_LABEL[engineType]
                        ) : (
                          <Badge variant="destructive" className="gap-1">
                            <AlertTriangle className="h-3 w-3" aria-hidden />
                            {rule.rule_type}: motor não avalia
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-sm">{describeCondition(rule)}</TableCell>
                      <TableCell>
                        <Badge variant={tagSlugs.has(rule.tag_slug) ? 'secondary' : 'destructive'}>
                          {tagName(rule.tag_slug)}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Switch
                          checked={rule.is_active ?? false}
                          onCheckedChange={(v) => toggle.mutate({ id: rule.id, isActive: v })}
                          aria-label={`Ativar regra ${rule.rule_name}`}
                        />
                      </TableCell>
                      <TableCell className="text-right">
                        {engineType && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => openEdit(rule)}
                            aria-label={`Editar regra ${rule.rule_name}`}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <AutoTagRuleDialog
        open={dialogOpen}
        rule={editing}
        tags={tagsQuery.data ?? []}
        saving={save.isPending}
        onClose={closeDialog}
        onSave={handleSave}
      />

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Reaplicar tags a todos os produtos?"
        description="Roda todas as regras ativas em cada produto ativo do catálogo. Só adiciona tags que faltam; nenhuma tag existente é removida. Pode levar alguns minutos."
        confirmLabel="Reaplicar"
        onConfirm={() => {
          setConfirmOpen(false);
          void reapply.run();
        }}
      />
    </div>
  );
}
