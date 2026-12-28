/**
 * Seletor do tom do laser para as gravações cuja tabela de preço oferece tons
 * (`tom_options`). Sem escolha, nada é gravado e a produção segue o padrão da tabela.
 */
import { useQuery } from '@tanstack/react-query';
import type { QuoteItemPersonalization } from '@/hooks/quotes/quoteTypes';
import { supabase } from '@/integrations/supabase/client';
import { notesWithTone, toneFromNotes } from '@/lib/customization/laserTone';
import { tableCodeFromNotes } from '@/lib/customization/sublimationRule';

/** Só estas famílias de tabela são laser; o resto não tem tom para escolher. */
const TABELA_LASER = /^(CO2|FIBER|LUV|PLAQ)-/;

interface ToneOption {
  name: string;
  isDefault: boolean;
}

function parseOptions(value: unknown): ToneOption[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry: unknown) => {
    if (typeof entry !== 'object' || entry === null) return [];
    const name: unknown = Reflect.get(entry, 'name');
    return typeof name === 'string' && name
      ? [{ name, isDefault: Reflect.get(entry, 'default') === true }]
      : [];
  });
}

async function lerTons(): Promise<Map<string, ToneOption[]>> {
  const { data, error } = await supabase
    .from('v_tabela_preco_gravacao_oficial_public')
    .select('codigo_tabela, tom_options')
    .not('tom_options', 'is', null);
  if (error) throw error;
  return new Map(
    (data ?? []).flatMap((row) => {
      const options = parseOptions(row.tom_options);
      return row.codigo_tabela && options.length ? [[row.codigo_tabela, options] as const] : [];
    }),
  );
}

interface LaserToneSelectProps {
  personalizations: QuoteItemPersonalization[];
  onChange: (personalizations: QuoteItemPersonalization[]) => void;
}

export function LaserToneSelect(props: LaserToneSelectProps) {
  // Sem laser no item não há consulta nem erro (o cache é compartilhado entre os itens).
  const temLaser = props.personalizations.some((p) =>
    TABELA_LASER.test(tableCodeFromNotes(p.notes)),
  );
  return temLaser ? <LaserToneFields {...props} /> : null;
}

function LaserToneFields({ personalizations, onChange }: LaserToneSelectProps) {
  const tons = useQuery({
    queryKey: ['laser-tone-options'],
    queryFn: lerTons,
    staleTime: 60 * 60_000,
  });

  if (tons.isError) {
    return (
      <p role="alert" className="text-xs text-destructive">
        Não foi possível carregar os tons do laser.{' '}
        <button type="button" className="underline" onClick={() => tons.refetch()}>
          Tentar novamente
        </button>
      </p>
    );
  }

  return (
    <>
      {personalizations.map((p, index) => {
        const options = tons.data?.get(tableCodeFromNotes(p.notes));
        if (!options) return null;
        const padrao = options.find((o) => o.isDefault)?.name;
        const rotulo = p.location_name || p.technique_name || 'gravação';
        return (
          <label
            key={`${p.location_code ?? index}-${p.technique_id}`}
            className="flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <span className="text-muted-foreground">Tom do laser — {rotulo}</span>
            <select
              className="h-8 rounded-md border border-input bg-background px-2 text-xs"
              value={toneFromNotes(p.notes)}
              onChange={(e) =>
                onChange(
                  personalizations.map((item, i) =>
                    i === index
                      ? { ...item, notes: notesWithTone(item.notes, e.target.value) }
                      : item,
                  ),
                )
              }
            >
              <option value="">{padrao ? `Padrão (${padrao})` : 'Padrão'}</option>
              {options.map((o) => (
                <option key={o.name} value={o.name}>
                  {o.name}
                </option>
              ))}
            </select>
          </label>
        );
      })}
    </>
  );
}
