/**
 * Aviso de gravação feita pelo fornecedor no item, com a troca para gravar por
 * fora. Nunca mostra custo nem o nome do fornecedor.
 */
import { useId, useState } from 'react';
import { PackageCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SupplierEngravingList } from './SupplierEngravingList';
import { useItemEngraving } from '@/hooks/quotes/useSupplierEngraving';
import {
  applySupplierEngraving,
  isSupplierApplicable,
  switchToPromoEngraving,
  type EngravingItem,
  type EngravingPatch,
} from '@/lib/engraving-supply/item';
import { BLOCK_MESSAGES, REASON_LABELS, type EngravingReason } from '@/lib/engraving-supply/types';

interface SupplierEngravingNoticeProps {
  item: EngravingItem;
  onChange: (patch: EngravingPatch) => void;
}

const BOX = 'space-y-2 rounded-md border border-primary/30 bg-primary/5 p-2 text-xs';

function ByOutsideForm({
  onConfirm,
  onCancel,
}: {
  onConfirm: (reason: EngravingReason, text: string) => void;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState<EngravingReason | ''>('');
  const [text, setText] = useState('');
  const reasonId = useId();
  const complete = !!reason && (reason !== 'outro' || !!text.trim());

  return (
    <div className="space-y-2">
      <div className="space-y-1">
        <Label htmlFor={reasonId} className="text-xs">
          Motivo para gravar por fora
        </Label>
        <select
          id={reasonId}
          className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
          value={reason}
          onChange={(e) => {
            const value = e.target.value;
            setReason(value === 'outro' || value === 'prazo' || value === 'tecnica' ? value : '');
          }}
        >
          <option value="">Escolha o motivo</option>
          <option value="prazo">{REASON_LABELS.prazo}</option>
          <option value="tecnica">{REASON_LABELS.tecnica}</option>
          <option value="outro">{REASON_LABELS.outro}</option>
        </select>
      </div>
      {reason === 'outro' && (
        <Input
          aria-label="Qual o motivo"
          placeholder="Qual o motivo?"
          maxLength={200}
          className="h-8 text-xs"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      )}
      <div className="flex gap-2">
        <Button
          type="button"
          size="sm"
          className="h-7 text-xs"
          disabled={!complete}
          onClick={() => reason && onConfirm(reason, text)}
        >
          Confirmar
        </Button>
        <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}

export function SupplierEngravingNotice({ item, onChange }: SupplierEngravingNoticeProps) {
  const { result, askedGroup, isError, refetch } = useItemEngraving(item);
  const [choosing, setChoosing] = useState(false);
  const source = item.engraving_source ?? null;
  const applicable = !!result && isSupplierApplicable(result);
  const hasOwn = !!item.personalizations?.length;
  const terms = item.engraving_terms ?? null;
  const leadDays = terms?.supplier_lead_days ?? null;

  const useSupplier = result && applicable && (
    <>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="h-7 text-xs"
        onClick={() => onChange(applySupplierEngraving(item, result, askedGroup))}
      >
        Usar a gravação do fornecedor
      </Button>
      {hasOwn && (
        <p className="text-muted-foreground">
          As gravações que o fornecedor faz deixam de ser cobradas; as demais seguem com a Promo.
        </p>
      )}
    </>
  );

  if (source === 'fornecedor') {
    return (
      <div role="status" className={BOX}>
        <p className="flex items-start gap-1.5 font-medium">
          <PackageCheck className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
          <span>
            Gravação inclusa pelo fornecedor
            {item.engraving_included_text ? `: ${item.engraving_included_text}` : ''}
          </span>
        </p>
        {leadDays !== null && (
          <p className="text-muted-foreground">Prazo do fornecedor: {leadDays} dias úteis.</p>
        )}
        <SupplierEngravingList item={item} onChange={onChange} />
        {choosing ? (
          <ByOutsideForm
            onCancel={() => setChoosing(false)}
            onConfirm={(reason, text) => {
              setChoosing(false);
              onChange(switchToPromoEngraving(item, reason, text));
            }}
          />
        ) : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            onClick={() => setChoosing(true)}
          >
            Gravar por fora
          </Button>
        )}
      </div>
    );
  }

  if (source === 'promo') {
    const reason = item.engraving_reason ? REASON_LABELS[item.engraving_reason] : null;
    return (
      <div role="status" className={BOX}>
        <p className="font-medium">
          Gravação por fora do fornecedor
          {reason ? `. Motivo: ${reason}` : ''}
          {item.engraving_reason_text ? ` (${item.engraving_reason_text})` : ''}
        </p>
        {useSupplier}
      </div>
    );
  }

  if (isError) {
    return (
      <div role="alert" className={BOX}>
        <p>Não foi possível conferir a gravação do fornecedor.</p>
        <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={refetch}>
          Tentar de novo
        </Button>
      </div>
    );
  }

  if (result?.bloqueio) {
    return (
      <p role="status" className={BOX}>
        A gravação do fornecedor não se aplica: {BLOCK_MESSAGES[result.bloqueio]}. Vale o cálculo
        normal.
      </p>
    );
  }

  if (!applicable) return null;
  return (
    <div role="status" className={BOX}>
      <p className="font-medium">
        O fornecedor entrega este produto gravado
        {result.included_text ? `: ${result.included_text}` : ''}
      </p>
      {useSupplier}
    </div>
  );
}
