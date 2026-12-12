import { useCallback, useState } from 'react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
import {
  Plus,
  Play,
  Pause,
  Workflow,
  Sparkles,
  Save,
  Loader2,
  Trash2,
  History,
  AlertTriangle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { STEP_TYPES } from './workflowConstants';
import { SortableStep } from './WorkflowStepCard';
import { WorkflowEditDialog } from './WorkflowEditDialog';
import { canRun, type WorkflowDefinition, type WorkflowStep } from './workflowModel';
import { useWorkflows } from '@/hooks/admin/useWorkflows';

export type { WorkflowDefinition, WorkflowStep } from './workflowModel';

// step_results vem do banco como jsonb: pode não ser array enquanto a execução
// está em andamento, então a contagem nunca assume um formato.
function countRunSteps(stepResults: unknown): number {
  return Array.isArray(stepResults) ? stepResults.length : 0;
}

const WORKFLOW_STATUS_CLASSES: Record<WorkflowDefinition['status'], string> = {
  draft: 'bg-muted text-muted-foreground',
  active: 'bg-primary/10 text-primary',
  paused: 'bg-warning/10 text-warning',
} as const;

const STATUS_LABEL: Record<WorkflowDefinition['status'], string> = {
  draft: 'Rascunho',
  active: 'Ativo',
  paused: 'Pausado',
};

export function WorkflowCanvas() {
  const wf = useWorkflows();
  const workflow = wf.selected;

  const [editDialog, setEditDialog] = useState<WorkflowStep | null>(null);
  const [editForm, setEditForm] = useState<Partial<WorkflowStep>>({});
  const [runInput, setRunInput] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      if (!over || active.id === over.id) return;
      wf.reorder(String(active.id), String(over.id));
    },
    [wf],
  );

  const openEdit = (step: WorkflowStep) => {
    setEditForm({ ...step });
    setEditDialog(step);
  };

  const saveEdit = () => {
    if (!editDialog) return;
    wf.updateStep(editDialog.id, editForm);
    setEditDialog(null);
  };

  const runCheck = canRun(workflow);

  if (wf.isLoading) {
    return (
      <Card className="border-border/50">
        <CardContent className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Carregando workflows...
        </CardContent>
      </Card>
    );
  }

  if (wf.isError) {
    return (
      <Card className="border-destructive/40">
        <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
          <AlertTriangle className="h-8 w-8 text-destructive" />
          <div>
            <h3 className="font-semibold">Não foi possível carregar os workflows</h3>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              {wf.error?.message ?? 'Erro desconhecido ao consultar o servidor.'}
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => wf.refetch().catch(() => undefined)}>
            Tentar novamente
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Seletor de workflow */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Select value={workflow.id ?? 'new'} onValueChange={(v) => (v === 'new' ? wf.createNew() : wf.select(v))}>
          <SelectTrigger className="sm:w-72" aria-label="Workflow selecionado">
            <SelectValue placeholder="Selecione um workflow" />
          </SelectTrigger>
          <SelectContent>
            {workflow.id === null && <SelectItem value="new">Novo workflow (não salvo)</SelectItem>}
            {wf.workflows.map((w) => (
              <SelectItem key={w.id} value={String(w.id)}>
                {w.name} — {STATUS_LABEL[w.status]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="outline" size="sm" onClick={wf.createNew} className="gap-1.5">
          <Plus className="h-4 w-4" />
          Novo
        </Button>
        <div className="flex-1" />
        {workflow.id && (
          <Button
            variant="ghost"
            size="sm"
            className="gap-1.5 text-destructive hover:text-destructive"
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2 className="h-4 w-4" />
            Excluir
          </Button>
        )}
      </div>

      {/* Workflow Header */}
      <Card className="border-border/50">
        <CardHeader className="pb-4">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-primary/10 p-2.5">
                <Workflow className="h-6 w-6 text-primary" />
              </div>
              <div className="min-w-0 flex-1">
                <Input
                  value={workflow.name}
                  onChange={(e) => wf.updateMeta({ name: e.target.value })}
                  aria-label="Nome do workflow"
                  maxLength={120}
                  className="h-auto border-none bg-transparent p-0 text-lg font-bold focus-visible:ring-0"
                />
                <Input
                  value={workflow.description}
                  onChange={(e) => wf.updateMeta({ description: e.target.value })}
                  aria-label="Descrição do workflow"
                  maxLength={500}
                  className="mt-0.5 h-auto border-none bg-transparent p-0 text-sm text-muted-foreground focus-visible:ring-0"
                  placeholder="Descrição do workflow..."
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge className={cn('text-xs', WORKFLOW_STATUS_CLASSES[workflow.status])}>
                {STATUS_LABEL[workflow.status]}
              </Badge>
              {wf.isDirty && (
                <Badge variant="outline" className="text-xs">
                  Alterações não salvas
                </Badge>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  wf.updateMeta({ status: workflow.status === 'active' ? 'paused' : 'active' })
                }
              >
                {workflow.status === 'active' ? (
                  <>
                    <Pause className="mr-1 h-4 w-4" />
                    Pausar
                  </>
                ) : (
                  <>
                    <Play className="mr-1 h-4 w-4" />
                    Ativar
                  </>
                )}
              </Button>
              <Button size="sm" onClick={wf.save} disabled={wf.isSaving || !wf.isDirty}>
                {wf.isSaving ? (
                  <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                ) : (
                  <Save className="mr-1 h-4 w-4" />
                )}
                Salvar
              </Button>
            </div>
          </div>
        </CardHeader>
      </Card>

      {/* Add Step Toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 text-sm font-medium text-muted-foreground">Adicionar:</span>
        {STEP_TYPES.map((type) => {
          const Icon = type.icon;
          return (
            <Button
              key={type.value}
              variant="outline"
              size="sm"
              onClick={() => wf.addStep(type.value as WorkflowStep['type'])}
              className={cn('gap-1.5', type.border, 'hover:bg-muted/50')}
            >
              <Icon className={cn('h-4 w-4', type.color)} />
              {type.label}
            </Button>
          );
        })}
      </div>

      {/* Canvas */}
      <Card className="min-h-[300px] border-border/50">
        <CardContent className="p-6">
          {workflow.steps.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="mb-4 rounded-full bg-muted/50 p-4">
                <Sparkles className="h-10 w-10 text-muted-foreground" />
              </div>
              <h3 className="font-display text-lg font-semibold text-muted-foreground">
                Canvas vazio
              </h3>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                Adicione etapas para criar seu fluxo de orquestração multiagente. Arraste para
                reordenar.
              </p>
              <Button variant="outline" size="sm" className="mt-4" onClick={() => wf.addStep('agent')}>
                <Plus className="mr-1 h-4 w-4" />
                Adicionar primeira etapa
              </Button>
            </div>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext
                items={workflow.steps.map((s) => s.id)}
                strategy={verticalListSortingStrategy}
              >
                <div className="space-y-8">
                  {workflow.steps.map((step, index) => (
                    <SortableStep
                      key={step.id}
                      step={step}
                      index={index}
                      totalSteps={workflow.steps.length}
                      onEdit={openEdit}
                      onDelete={wf.deleteStep}
                      onDuplicate={wf.duplicateStep}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )}
        </CardContent>
      </Card>

      {/* Step summary */}
      {workflow.steps.length > 0 && (
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span>
            {workflow.steps.length} etapa{workflow.steps.length > 1 ? 's' : ''}
          </span>
          <span>•</span>
          <span>{workflow.steps.filter((s) => s.type === 'agent').length} agente(s)</span>
          <span>•</span>
          <span>{workflow.steps.filter((s) => s.type === 'tool').length} ferramenta(s)</span>
        </div>
      )}

      {/* Execução */}
      <Card className="border-border/50">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <Play className="h-4 w-4 text-primary" />
            <h2 className="font-display text-base font-semibold">Executar</h2>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <Textarea
            value={runInput}
            onChange={(e) => setRunInput(e.target.value)}
            placeholder="Informe o texto de entrada do workflow (opcional) e clique em Executar."
            aria-label="Texto de entrada do workflow"
            maxLength={4000}
            className="min-h-[80px] text-sm"
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={() => wf.run(runInput).catch(() => undefined)} disabled={!runCheck.ok || wf.isRunning}>
              {wf.isRunning ? (
                <Loader2 className="mr-1 h-4 w-4 animate-spin" />
              ) : (
                <Play className="mr-1 h-4 w-4" />
              )}
              {wf.isRunning ? 'Executando...' : 'Executar workflow'}
            </Button>
            {!runCheck.ok && (
              <span className="text-xs text-muted-foreground">{runCheck.reason}</span>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Histórico */}
      <Card className="border-border/50">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-muted-foreground" />
            <h2 className="font-display text-base font-semibold">Últimas execuções</h2>
          </div>
        </CardHeader>
        <CardContent>
          {!workflow.id ? (
            <p className="text-sm text-muted-foreground">Salve o workflow para ver o histórico.</p>
          ) : wf.runsLoading ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Carregando histórico...
            </p>
          ) : wf.runs.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nenhuma execução registrada. Ative o workflow e clique em Executar.
            </p>
          ) : (
            <ul className="space-y-2">
              {wf.runs.map((run) => (
                <li key={run.id} className="rounded-lg border border-border/60 p-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant={run.status === 'failed' ? 'destructive' : 'secondary'}
                      className="text-[10px]"
                    >
                      {run.status === 'succeeded'
                        ? 'Concluído'
                        : run.status === 'failed'
                          ? 'Falhou'
                          : 'Em execução'}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      {new Date(run.created_at).toLocaleString('pt-BR')}
                    </span>
                    {run.duration_ms !== null && (
                      <span className="text-xs text-muted-foreground">
                        {(run.duration_ms / 1000).toFixed(1)}s
                      </span>
                    )}
                    <span className="text-xs text-muted-foreground">
                      {countRunSteps(run.step_results)} etapa(s)
                    </span>
                  </div>
                  {run.error_message && (
                    <p className="mt-1 text-xs text-destructive">{run.error_message}</p>
                  )}
                  {run.output_text && (
                    <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-xs text-muted-foreground">
                      {run.output_text}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Edit Step Dialog */}
      <WorkflowEditDialog
        step={editDialog}
        form={editForm}
        onFormChange={setEditForm}
        onSave={saveEdit}
        onClose={() => setEditDialog(null)}
      />

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir este workflow?</AlertDialogTitle>
            <AlertDialogDescription>
              "{workflow.name}" e todo o histórico de execuções serão apagados. Esta ação não pode
              ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                wf.remove();
                setConfirmDelete(false);
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}