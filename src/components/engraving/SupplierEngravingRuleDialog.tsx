/** Cria ou edita uma regra; avisa conflito e quem vence antes de salvar. */
import { useState, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { SupplierProductPicker } from './SupplierProductPicker';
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
import { Textarea } from '@/components/ui/textarea';
import {
  competingRules,
  findConflictingRule,
  parseRuleForm,
  ruleLevel,
  rulePeriodLabel,
  ruleToForm,
  type RuleForm,
} from '@/lib/engraving-supply/rules';
import {
  PRICE_SOURCE_LABELS,
  RULE_LEVEL_LABELS,
  TECHNIQUE_GROUP_LABELS,
  techniqueGroupLabel,
  type SupplyRule,
  type SupplyRuleInput,
} from '@/lib/engraving-supply/types';
import { todayInSaoPaulo } from '@/lib/lead-time/formatDate';

const SELECT_CLASS = 'h-10 w-full rounded-md border border-input bg-background px-3 text-sm';

interface SupplierEngravingRuleDialogProps {
  rule: SupplyRule | null;
  rules: readonly SupplyRule[];
  suppliers: ReadonlyArray<{ id: string; name: string }>;
  groups: ReadonlyArray<{ id: string; group_name: string }>;
  /** Chave geral: desligada, a regra só pode ser salva desligada. */
  enabled: boolean;
  initialSupplierId: string;
  initialProductName: string;
  saving: boolean;
  onSave: (input: SupplyRuleInput) => void;
  onClose: () => void;
}

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

const describe = (rule: SupplyRule) =>
  `${RULE_LEVEL_LABELS[ruleLevel(rule)]}, ${techniqueGroupLabel(rule.technique_group).toLowerCase()} (${rulePeriodLabel(rule)})`;

export function SupplierEngravingRuleDialog({
  rule,
  rules,
  suppliers,
  groups,
  enabled,
  initialSupplierId,
  initialProductName,
  saving,
  onSave,
  onClose,
}: SupplierEngravingRuleDialogProps) {
  const [form, setForm] = useState<RuleForm>(() => ruleToForm(rule, initialSupplierId));
  const [productName, setProductName] = useState(initialProductName);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<RuleForm>) => {
    setForm((prev) => ({ ...prev, ...patch }));
    setError(null);
  };

  const parsed = parseRuleForm(form, enabled && (rule?.is_active ?? true));
  const draft = 'input' in parsed ? parsed.input : null;
  const selfId = rule?.id ?? null;
  const conflict = draft ? findConflictingRule(draft, rules, selfId) : null;
  const competing = draft ? competingRules(draft, rules, selfId, todayInSaoPaulo()) : null;

  const submit = () => {
    if ('error' in parsed) {
      setError(parsed.error);
      return;
    }
    if (!conflict) onSave(parsed.input);
  };

  const numberField = (
    id: string,
    label: string,
    key:
      | 'leadDays'
      | 'maxColors'
      | 'maxEngravings'
      | 'maxHeight'
      | 'maxWidth'
      | 'minQuantity'
      | 'pricePercent',
    whenEmpty?: string,
  ) => (
    <Field id={id} label={label}>
      <Input
        id={id}
        inputMode="decimal"
        placeholder={whenEmpty}
        value={form[key]}
        onChange={(e) => set({ [key]: e.target.value })}
      />
      {whenEmpty && !form[key] && (
        <p className="text-xs text-muted-foreground">Vazio: {whenEmpty}</p>
      )}
    </Field>
  );

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{rule ? 'Editar regra' : 'Nova regra'}</DialogTitle>
          <DialogDescription>
            Vale a regra mais específica: produto, depois grupo de produtos, depois fornecedor; em
            cada um, a que diz a técnica vem antes.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="rule-supplier" label="Fornecedor">
            <select
              id="rule-supplier"
              className={SELECT_CLASS}
              value={form.supplierId}
              onChange={(e) => {
                set({ supplierId: e.target.value, productId: '' });
                setProductName('');
              }}
            >
              <option value="">Escolha</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
          <Field id="rule-scope" label="Vale para">
            <select
              id="rule-scope"
              className={SELECT_CLASS}
              value={form.scope}
              onChange={(e) => {
                const value = e.target.value;
                set({ scope: value === 'grupo' || value === 'produto' ? value : 'fornecedor' });
              }}
            >
              <option value="fornecedor">Todos os produtos do fornecedor</option>
              <option value="grupo">Um grupo de produtos</option>
              <option value="produto">Um produto</option>
            </select>
          </Field>
          {form.scope === 'grupo' && (
            <Field id="rule-group" label="Grupo de produtos">
              <select
                id="rule-group"
                className={SELECT_CLASS}
                value={form.productGroupId}
                onChange={(e) => set({ productGroupId: e.target.value })}
              >
                <option value="">Escolha</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.group_name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {form.scope === 'produto' && (
            <div className="sm:col-span-2">
              <SupplierProductPicker
                id="rule-product"
                supplierId={form.supplierId}
                selectedName={form.productId ? productName : ''}
                onSelect={(product) => {
                  set({ productId: product.id });
                  setProductName(product.name);
                }}
              />
            </div>
          )}
          <Field id="rule-technique" label="Técnica">
            <select
              id="rule-technique"
              className={SELECT_CLASS}
              value={form.techniqueGroup}
              onChange={(e) => set({ techniqueGroup: e.target.value })}
            >
              <option value="">Qualquer técnica</option>
              {Object.entries(TECHNIQUE_GROUP_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <Field id="rule-mode" label="Gravação">
            <select
              id="rule-mode"
              className={SELECT_CLASS}
              value={form.mode}
              onChange={(e) => set({ mode: e.target.value === 'custo' ? 'custo' : 'inclusa' })}
            >
              <option value="inclusa">Inclusa pelo fornecedor</option>
              <option value="custo">Cobrada como custo (cálculo da Promo)</option>
            </select>
          </Field>

          {form.mode === 'inclusa' && (
            <>
              <div className="sm:col-span-2">
                <Field id="rule-text" label="O que vem gravado (o vendedor lê)">
                  <Textarea
                    id="rule-text"
                    placeholder="vazio: o texto que o fornecedor informa"
                    maxLength={300}
                    rows={2}
                    value={form.includedText}
                    onChange={(e) => set({ includedText: e.target.value })}
                  />
                </Field>
              </div>
              <Field id="rule-source" label="De onde sai a diferença de preço">
                <select
                  id="rule-source"
                  className={SELECT_CLASS}
                  value={form.priceSource}
                  onChange={(e) => {
                    const value = e.target.value;
                    set({
                      priceSource:
                        value === 'percentual' || value === 'sem_acrescimo' ? value : 'fornecedor',
                    });
                  }}
                >
                  {Object.entries(PRICE_SOURCE_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </Field>
              {form.priceSource === 'percentual' &&
                numberField('rule-percent', 'Percentual (%)', 'pricePercent')}
            </>
          )}

          {form.mode === 'inclusa' && (
            <>
              {numberField('rule-engravings', 'Gravações inclusas', 'maxEngravings')}
              {numberField('rule-min', 'Quantidade mínima', 'minQuantity', 'a do fornecedor')}
              {numberField(
                'rule-lead',
                'Prazo do fornecedor (dias úteis)',
                'leadDays',
                'não informado',
              )}
              {numberField('rule-colors', 'Máximo de cores', 'maxColors', 'sem limite')}
              {numberField('rule-width', 'Largura máxima (cm)', 'maxWidth', 'sem limite')}
              {numberField('rule-height', 'Altura máxima (cm)', 'maxHeight', 'sem limite')}
            </>
          )}
          <Field id="rule-from" label="Vale a partir de">
            <Input
              id="rule-from"
              type="date"
              value={form.validFrom}
              onChange={(e) => set({ validFrom: e.target.value })}
            />
          </Field>
          <Field id="rule-until" label="Vale até">
            <Input
              id="rule-until"
              type="date"
              value={form.validUntil}
              onChange={(e) => set({ validUntil: e.target.value })}
            />
          </Field>
          <div className="sm:col-span-2">
            <Field id="rule-note" label="Observação interna">
              <Input
                id="rule-note"
                value={form.note}
                onChange={(e) => set({ note: e.target.value })}
              />
            </Field>
          </div>
        </div>

        {!enabled && (
          <p className="text-xs text-warning">
            A chave geral está desligada: a regra é salva desligada.
          </p>
        )}
        {conflict && (
          <p role="alert" className="text-sm text-destructive">
            Já existe uma regra ativa para o mesmo alvo e período: {describe(conflict)}. Edite ou
            desligue a outra antes.
          </p>
        )}
        {!conflict && !!competing?.beats.length && (
          <p className="text-xs text-muted-foreground">
            Onde as duas servirem, esta vence: {competing.beats.map(describe).join('; ')}.
          </p>
        )}
        {!conflict && !!competing?.losesTo.length && (
          <p className="text-xs text-warning">
            Onde as duas servirem, vence a outra: {competing.losesTo.map(describe).join('; ')}.
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={saving || !!conflict}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Salvar regra
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
