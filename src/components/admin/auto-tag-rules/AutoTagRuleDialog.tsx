import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import type { TagOption, RulePayload } from '@/hooks/admin/useAutoTagRules';
import {
  EMPTY_RULE_FORM,
  ENGINE_RULE_TYPES,
  OPERATORS_BY_TYPE,
  OPERATOR_LABEL,
  RULE_TYPE_LABEL,
  ruleToForm,
  toRulePayload,
  isEngineRuleType,
  validateAutoTagRule,
  type AutoTagRuleErrors,
  type AutoTagRuleForm,
  type AutoTagRuleRow,
  type EngineRuleType,
} from './autoTagRuleModel';

interface Props {
  open: boolean;
  /** Regra em edição; `null` cria uma nova. */
  rule: AutoTagRuleRow | null;
  tags: TagOption[];
  saving: boolean;
  onClose: () => void;
  onSave: (payload: RulePayload, id?: string) => void;
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p className="text-xs text-destructive" role="alert">
      {message}
    </p>
  );
}

export function AutoTagRuleDialog({ open, rule, tags, saving, onClose, onSave }: Props) {
  const [form, setForm] = useState<AutoTagRuleForm>(EMPTY_RULE_FORM);
  const [errors, setErrors] = useState<AutoTagRuleErrors>({});

  useEffect(() => {
    if (open) {
      setForm(rule ? ruleToForm(rule) : EMPTY_RULE_FORM);
      setErrors({});
    }
  }, [open, rule]);

  const slugs = useMemo(() => new Set(tags.map((t) => t.slug)), [tags]);
  const isNumeric = form.rule_type === 'price' || form.rule_type === 'stock';
  const isBetween = form.rule_type === 'price' && form.condition_operator === 'between';

  const set = <K extends keyof AutoTagRuleForm>(key: K, value: AutoTagRuleForm[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const changeType = (type: EngineRuleType) =>
    setForm((prev) => ({
      ...prev,
      rule_type: type,
      condition_operator: OPERATORS_BY_TYPE[type][0],
      condition_value: '',
      condition_value_max: '',
    }));

  const submit = () => {
    const found = validateAutoTagRule(form, slugs);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    onSave(toRulePayload(form), rule?.id);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent data-testid="auto-tag-rule-dialog">
        <DialogHeader>
          <DialogTitle>{rule ? 'Editar regra de tag' : 'Nova regra de tag'}</DialogTitle>
          <DialogDescription>
            A regra aplica a tag a todo produto ativo que atender a condição. Ela só adiciona tags,
            nunca remove.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="atr-name">Nome da regra</Label>
            <Input
              id="atr-name"
              value={form.rule_name}
              onChange={(e) => set('rule_name', e.target.value)}
            />
            <FieldError message={errors.rule_name} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="atr-type">Tipo</Label>
              <Select
                value={form.rule_type}
                onValueChange={(v) => {
                  if (isEngineRuleType(v)) changeType(v);
                }}
              >
                <SelectTrigger id="atr-type" data-testid="atr-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ENGINE_RULE_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>
                      {RULE_TYPE_LABEL[t]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="atr-operator">Condição</Label>
              <Select
                value={form.condition_operator}
                onValueChange={(v) => set('condition_operator', v)}
              >
                <SelectTrigger id="atr-operator" data-testid="atr-operator">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {OPERATORS_BY_TYPE[form.rule_type].map((op) => (
                    <SelectItem key={op} value={op}>
                      {OPERATOR_LABEL[op] ?? op}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError message={errors.condition_operator} />
            </div>
          </div>

          <div className={isBetween ? 'grid gap-4 sm:grid-cols-2' : 'space-y-1.5'}>
            <div className="space-y-1.5">
              <Label htmlFor="atr-value">{isBetween ? 'Valor mínimo' : 'Valor'}</Label>
              <Input
                id="atr-value"
                inputMode={isNumeric ? 'decimal' : 'text'}
                value={form.condition_value}
                onChange={(e) => set('condition_value', e.target.value)}
              />
              <FieldError message={errors.condition_value} />
            </div>
            {isBetween && (
              <div className="space-y-1.5">
                <Label htmlFor="atr-value-max">Valor máximo</Label>
                <Input
                  id="atr-value-max"
                  inputMode="decimal"
                  value={form.condition_value_max}
                  onChange={(e) => set('condition_value_max', e.target.value)}
                />
                <FieldError message={errors.condition_value_max} />
              </div>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="atr-tag">Tag aplicada</Label>
              <Select value={form.tag_slug} onValueChange={(v) => set('tag_slug', v)}>
                <SelectTrigger id="atr-tag" data-testid="atr-tag">
                  <SelectValue placeholder="Escolha a tag" />
                </SelectTrigger>
                <SelectContent>
                  {tags.map((t) => (
                    <SelectItem key={t.slug} value={t.slug}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError message={errors.tag_slug} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="atr-priority">Prioridade (menor roda primeiro)</Label>
              <Input
                id="atr-priority"
                inputMode="numeric"
                value={form.priority}
                onChange={(e) => set('priority', e.target.value)}
              />
              <FieldError message={errors.priority} />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Switch
              id="atr-active"
              checked={form.is_active}
              onCheckedChange={(v) => set('is_active', v)}
            />
            <Label htmlFor="atr-active">Regra ativa</Label>
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={saving} data-testid="atr-save">
            {saving ? 'Salvando…' : 'Salvar regra'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
