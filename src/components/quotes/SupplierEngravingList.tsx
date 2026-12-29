/**
 * Num item com gravação do fornecedor: quais gravações são dele (sem custo),
 * quais são nossas e quando a escolha vai pedir aprovação.
 */
import { Checkbox } from '@/components/ui/checkbox';
import { useTechniqueGroups } from '@/hooks/quotes/useSupplierEngraving';
import {
  needsPrice,
  setSupplierEngraved,
  supplierFitProblems,
  supplierPositions,
  type EngravingItem,
  type EngravingPatch,
} from '@/lib/engraving-supply/item';

interface SupplierEngravingListProps {
  item: EngravingItem;
  onChange: (patch: EngravingPatch) => void;
}

export function SupplierEngravingList({ item, onChange }: SupplierEngravingListProps) {
  const personalizations = item.personalizations ?? [];
  const groups = useTechniqueGroups(personalizations.map((p) => p.technique_id));
  const terms = item.engraving_terms ?? null;
  if (!terms) return null;
  const included = terms.max_engravings;
  const tooMany = supplierPositions(item) > included;

  return (
    <div className="space-y-1">
      <p className="text-muted-foreground">
        O fornecedor inclui {included === 1 ? '1 gravação' : `${included} gravações`}; o que passar
        disso é nosso e é cobrado.
      </p>
      {personalizations.length > 0 && (
        <ul className="space-y-1">
          {personalizations.map((p, index) => {
            const name =
              [p.location_name, p.technique_name].filter(Boolean).join(': ') ||
              `Gravação ${index + 1}`;
            const mine = p.supplier_engraved === true;
            const problems =
              mine && groups.has(p.technique_id)
                ? supplierFitProblems(terms, p, groups.get(p.technique_id) ?? null)
                : [];
            return (
              <li key={`${p.technique_id}-${p.location_name ?? index}`}>
                <label className="flex items-start gap-2">
                  <Checkbox
                    checked={mine}
                    onCheckedChange={(checked) =>
                      onChange(setSupplierEngraved(item, index, checked === true))
                    }
                  />
                  <span>
                    {name}
                    <span className="block text-muted-foreground">
                      {mine
                        ? 'Do fornecedor, sem custo'
                        : needsPrice(p)
                          ? 'Nossa: calculando o preço. Se não mudar, configure de novo.'
                          : 'Nossa, cobrada'}
                    </span>
                  </span>
                </label>
                {problems.length > 0 && (
                  <p className="text-warning">
                    Vai pedir aprovação do Coordenador: {problems.join('; ')}.
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {tooMany && (
        <p className="text-warning">
          Vai pedir aprovação do Coordenador: há mais gravações marcadas como do fornecedor do que
          ele inclui.
        </p>
      )}
    </div>
  );
}
