/**
 * QuoteIssuerCompanySelect — escolha da empresa que vai faturar (rodapé da proposta).
 *
 * DD-133 (decisão do dono, 08/12/2026): sem escolha, a proposta sai sem CNPJ e sem razão
 * social. Não existe empresa padrão.
 */
import { Building } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { formatIssuerCnpj, type IssuerCompanyRow } from '@/lib/quotes/issuerCompany';
import { qvType } from './quote-view-typography';
import { SectionEyebrow } from './SectionEyebrow';

/** Valor do item "sem empresa" (o Select não aceita string vazia). */
const NONE_VALUE = '__none__';

export interface QuoteIssuerCompanySelectProps {
  companies: IssuerCompanyRow[];
  selectedId: string | null;
  isLoading?: boolean;
  isSaving?: boolean;
  onChange: (id: string | null) => void;
}

export function QuoteIssuerCompanySelect({
  companies,
  selectedId,
  isLoading = false,
  isSaving = false,
  onChange,
}: QuoteIssuerCompanySelectProps) {
  // Arquivada só aparece se for a que o orçamento já escolheu.
  const options = companies.filter((c) => !c.archived_at || c.id === selectedId);

  return (
    <div className="md:col-span-2" data-testid="quote-issuer-company">
      <SectionEyebrow icon={Building}>Empresa que vai faturar</SectionEyebrow>
      {options.length === 0 ? (
        <p className="text-xs italic text-muted-foreground">
          {isLoading
            ? 'Carregando empresas...'
            : 'Nenhuma empresa cadastrada. A proposta sai sem CNPJ e sem razão social.'}
        </p>
      ) : (
        <div className="space-y-1">
          <Select
            value={selectedId ?? NONE_VALUE}
            onValueChange={(value) => onChange(value === NONE_VALUE ? null : value)}
            disabled={isLoading || isSaving}
          >
            <SelectTrigger className="max-w-md" aria-label="Empresa que vai faturar">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE_VALUE}>Não escolhida (proposta sem CNPJ)</SelectItem>
              {options.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.legal_name} — {formatIssuerCnpj(c.cnpj)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {!selectedId && (
            <p className={qvType.meta}>Sem empresa escolhida, a proposta sai sem CNPJ.</p>
          )}
        </div>
      )}
    </div>
  );
}
