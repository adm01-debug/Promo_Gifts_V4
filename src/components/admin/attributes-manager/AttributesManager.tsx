/**
 * Aba "Atributos" em Cadastros: dicionário de atributos técnicos dos produtos
 * (attribute_groups + attribute_definitions). Sem exclusão: só desativar.
 */
import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Loader2, Pencil, Plus, SlidersHorizontal } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Switch } from '@/components/ui/switch';
import {
  countProductsUsingAttribute,
  useAttributeDefinitions,
  type AttributeDefinition,
} from '@/hooks/catalog/useAttributeDefinitions';
import { useAttributeGroups, type AttributeGroup } from '@/hooks/catalog/useAttributeGroups';
import { slugify } from '@/lib/crm/ramos-catalogo';
import { AttributeDefinitionDialog } from './AttributeDefinitionDialog';
import { AttributeGroupDialog } from './AttributeGroupDialog';
import {
  ATTRIBUTE_DATA_TYPE_LABELS,
  activeDefinitionsInGroup,
  isAttributeDataType,
  isListType,
  normalizePossibleValues,
  reorderPairs,
  slugifyAttribute,
  type DefinitionFormValues,
  type GroupFormValues,
} from './attributeUtils';

export function AttributesManager() {
  const groupsApi = useAttributeGroups();
  const defsApi = useAttributeDefinitions();
  const { groups, createGroup, updateGroup, reorderGroups } = groupsApi;
  const { definitions, createDefinition, updateDefinition } = defsApi;

  const [groupDialog, setGroupDialog] = useState<{ open: boolean; group: AttributeGroup | null }>({
    open: false,
    group: null,
  });
  const [defDialog, setDefDialog] = useState<{
    open: boolean;
    definition: AttributeDefinition | null;
    groupId?: string;
  }>({ open: false, definition: null });
  const [deactivateTarget, setDeactivateTarget] = useState<{
    definition: AttributeDefinition;
    products: number;
  } | null>(null);

  const isLoading = groupsApi.isLoading || defsApi.isLoading;
  const isError = groupsApi.isError || defsApi.isError;

  const defsByGroup = useMemo(() => {
    const map = new Map<string, AttributeDefinition[]>();
    for (const d of definitions) {
      const key = d.group_id ?? '';
      map.set(key, [...(map.get(key) ?? []), d]);
    }
    return map;
  }, [definitions]);
  const orphanDefs = defsByGroup.get('') ?? [];

  const saveGroup = (values: GroupFormValues) => {
    const base = {
      name: values.name.trim(),
      description: values.description.trim() || null,
      icon: values.icon,
      is_active: values.is_active,
    };
    const done = { onSuccess: () => setGroupDialog({ open: false, group: null }) };
    if (groupDialog.group) {
      if (
        !values.is_active &&
        groupDialog.group.is_active !== false &&
        activeDefinitionsInGroup(groupDialog.group.id, definitions) > 0
      ) {
        toast.error('Mova ou desative os atributos deste grupo antes de desativá-lo.');
        return;
      }
      updateGroup.mutate({ id: groupDialog.group.id, patch: base }, done);
    } else {
      const nextOrder = groups.reduce((m, g) => Math.max(m, g.display_order ?? 0), 0) + 1;
      createGroup.mutate({ ...base, slug: slugify(values.name), display_order: nextOrder }, done);
    }
  };

  const toggleGroup = (group: AttributeGroup, active: boolean) => {
    if (!active && activeDefinitionsInGroup(group.id, definitions) > 0) {
      toast.error('Mova ou desative os atributos deste grupo antes de desativá-lo.');
      return;
    }
    updateGroup.mutate({ id: group.id, patch: { is_active: active } });
  };

  const moveGroup = (index: number, direction: -1 | 1) => {
    const pairs = reorderPairs(groups, index, direction);
    if (pairs.length) reorderGroups.mutate(pairs);
  };

  const saveDefinition = (values: DefinitionFormValues) => {
    const possible = isListType(values.data_type)
      ? normalizePossibleValues(values.possible_values_text)
      : null;
    const base = {
      display_name: values.display_name.trim(),
      description: values.description.trim() || null,
      group_id: values.group_id,
      data_type: values.data_type,
      unit: values.unit.trim() || null,
      possible_values: possible,
      is_filterable: values.is_filterable,
      is_comparable: values.is_comparable,
      is_visible: values.is_visible,
      is_searchable: values.is_searchable,
      is_required: values.is_required,
      is_active: values.is_active,
      display_order: values.display_order,
    };
    const done = { onSuccess: () => setDefDialog({ open: false, definition: null }) };
    if (defDialog.definition) {
      updateDefinition.mutate({ id: defDialog.definition.id, patch: base }, done);
    } else {
      createDefinition.mutate(
        { ...base, name: values.name.trim(), slug: slugifyAttribute(values.name) },
        done,
      );
    }
  };

  const toggleDefinition = async (definition: AttributeDefinition, active: boolean) => {
    if (active) {
      updateDefinition.mutate({ id: definition.id, patch: { is_active: true } });
      return;
    }
    let products = 0;
    try {
      products = await countProductsUsingAttribute(definition.slug);
    } catch {
      // Sem a contagem não dá para avisar; a desativação segue (é reversível).
    }
    if (products > 0) setDeactivateTarget({ definition, products });
    else updateDefinition.mutate({ id: definition.id, patch: { is_active: false } });
  };

  const confirmDeactivate = () => {
    if (!deactivateTarget) return;
    updateDefinition.mutate(
      { id: deactivateTarget.definition.id, patch: { is_active: false } },
      { onSuccess: () => setDeactivateTarget(null) },
    );
  };

  const takenSlugs = definitions.map((d) => d.slug);
  const saving = createGroup.isPending || updateGroup.isPending;
  const savingDef = createDefinition.isPending || updateDefinition.isPending;

  return (
    <div className="space-y-5" data-testid="attributes-manager">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-primary/10 p-2 text-primary">
            <SlidersHorizontal className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold">Atributos técnicos</h2>
            <p className="text-sm text-muted-foreground">
              Dicionário dos atributos dos produtos (capacidade, material, tempo quente...), por
              grupo.
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setGroupDialog({ open: true, group: null })}>
            <Plus className="mr-1.5 h-4 w-4" />
            Novo grupo
          </Button>
          <Button
            onClick={() => setDefDialog({ open: true, definition: null })}
            disabled={groups.length === 0}
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Nova definição
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Carregando atributos...
        </div>
      ) : isError ? (
        <div
          role="alert"
          className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/5 py-10 text-center text-sm text-destructive"
        >
          <p>Não foi possível carregar os atributos.</p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void groupsApi.refetch();
              void defsApi.refetch();
            }}
          >
            Tentar novamente
          </Button>
        </div>
      ) : groups.length === 0 ? (
        <div className="space-y-3 rounded-lg border border-dashed py-12 text-center text-sm text-muted-foreground">
          <p>Nenhum grupo de atributos cadastrado.</p>
          <Button onClick={() => setGroupDialog({ open: true, group: null })}>Novo grupo</Button>
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map((group, index) => {
            const defs = defsByGroup.get(group.id) ?? [];
            return (
              <section
                key={group.id}
                className="rounded-lg border bg-card"
                data-testid={`attribute-group-${group.slug}`}
              >
                <header className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
                  <div className="flex items-center gap-2">
                    <h3 className="font-medium">{group.name}</h3>
                    <Badge variant="secondary">{defs.length}</Badge>
                    {group.is_active === false && <Badge variant="outline">Inativo</Badge>}
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Subir grupo ${group.name}`}
                      disabled={index === 0 || reorderGroups.isPending}
                      onClick={() => moveGroup(index, -1)}
                    >
                      <ArrowUp className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Descer grupo ${group.name}`}
                      disabled={index === groups.length - 1 || reorderGroups.isPending}
                      onClick={() => moveGroup(index, 1)}
                    >
                      <ArrowDown className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Editar grupo ${group.name}`}
                      onClick={() => setGroupDialog({ open: true, group })}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Switch
                      aria-label={`Ativar grupo ${group.name}`}
                      checked={group.is_active !== false}
                      onCheckedChange={(v) => toggleGroup(group, v)}
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setDefDialog({ open: true, definition: null, groupId: group.id })
                      }
                    >
                      <Plus className="mr-1 h-3.5 w-3.5" />
                      Atributo
                    </Button>
                  </div>
                </header>
                {defs.length === 0 ? (
                  <p className="px-4 py-4 text-sm text-muted-foreground">
                    Nenhum atributo neste grupo.
                  </p>
                ) : (
                  <ul className="divide-y">
                    {defs.map((def) => (
                      <li key={def.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                        <div className="min-w-[200px] flex-1">
                          <div className="flex items-center gap-2 text-sm font-medium">
                            {def.display_name}
                            {def.unit && (
                              <span className="text-xs font-normal text-muted-foreground">
                                ({def.unit})
                              </span>
                            )}
                          </div>
                          <div className="font-mono text-xs text-muted-foreground">{def.slug}</div>
                        </div>
                        <Badge variant="outline">
                          {isAttributeDataType(def.data_type)
                            ? ATTRIBUTE_DATA_TYPE_LABELS[def.data_type]
                            : def.data_type}
                        </Badge>
                        {def.is_filterable && <Badge variant="secondary">Filtro</Badge>}
                        {def.is_comparable && <Badge variant="secondary">Comparação</Badge>}
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Editar atributo ${def.display_name}`}
                          onClick={() => setDefDialog({ open: true, definition: def })}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Switch
                          aria-label={`Ativar atributo ${def.display_name}`}
                          checked={def.is_active !== false}
                          onCheckedChange={(v) => {
                            toggleDefinition(def, v).catch(() => undefined);
                          }}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
          {orphanDefs.length > 0 && (
            <p className="text-xs text-muted-foreground">
              {orphanDefs.length} atributo(s) sem grupo — edite-os para escolher um grupo.
            </p>
          )}
        </div>
      )}

      <AttributeGroupDialog
        open={groupDialog.open}
        onOpenChange={(open) => setGroupDialog((s) => ({ ...s, open }))}
        group={groupDialog.group}
        takenSlugs={groups.map((g) => g.slug)}
        saving={saving}
        onSave={saveGroup}
      />
      <AttributeDefinitionDialog
        open={defDialog.open}
        onOpenChange={(open) => setDefDialog((s) => ({ ...s, open }))}
        definition={defDialog.definition}
        groups={groups}
        defaultGroupId={defDialog.groupId}
        takenSlugs={takenSlugs}
        saving={savingDef}
        onSave={saveDefinition}
      />
      <ConfirmDialog
        open={deactivateTarget !== null}
        onOpenChange={(o) => !o && setDeactivateTarget(null)}
        variant="warning"
        title="Desativar atributo em uso?"
        description={
          deactivateTarget
            ? `"${deactivateTarget.definition.display_name}" está preenchido em ${deactivateTarget.products} produto(s). Os valores são mantidos; o atributo só deixa de ser oferecido. Dá para reativar depois.`
            : ''
        }
        confirmLabel="Desativar"
        cancelLabel="Cancelar"
        onConfirm={confirmDeactivate}
        loading={updateDefinition.isPending}
        testId="attributes-deactivate-dialog"
      />
    </div>
  );
}
