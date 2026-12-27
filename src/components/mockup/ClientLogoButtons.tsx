/**
 * "Usar logo do cliente": oferece a versão colorida e a mono cadastradas no CRM.
 * No laser (ou técnica de uma cor) a mono vem primeiro. A importação manual segue igual.
 */
import { useQuery } from '@tanstack/react-query';
import { ImagePlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { selectCrmById } from '@/lib/crm-db';
import type { MockupClient } from './MockupConfigPanel';
import { classifyTechnique } from './techniqueColorUtils';

interface LogoVariantsRow {
  logo_color_url?: string | null;
  logo_mono_url?: string | null;
}

export function prefersMonoLogo(
  technique?: { name: string; code?: string | null; maxColors?: unknown } | null,
): boolean {
  if (!technique) return false;
  return technique.maxColors === 1 || classifyTechnique(technique.name, technique.code) === 'laser';
}

interface ClientLogoButtonsProps {
  client: MockupClient;
  preferMono?: boolean;
  onUse: (client: MockupClient) => void;
}

export function ClientLogoButtons({ client, preferMono = false, onUse }: ClientLogoButtonsProps) {
  // Consulta à parte: se o CRM não tiver as variantes, a ação segue com a logo principal.
  const { data } = useQuery({
    queryKey: ['mockup-client-logo-variants', client.id],
    queryFn: () =>
      selectCrmById<LogoVariantsRow>('companies', client.id, 'id, logo_color_url, logo_mono_url'),
    enabled: !!client.id,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const color = data?.logo_color_url || client.logo_url;
  const mono = data?.logo_mono_url;
  const variants = [
    ...(color ? [{ url: color, label: 'colorida' }] : []),
    ...(mono ? [{ url: mono, label: 'mono' }] : []),
  ];
  if (preferMono) variants.reverse();
  const [main, other] = variants;
  if (!main) return null;

  return (
    <div className="mt-2 space-y-1">
      <Button
        type="button"
        variant="outline"
        size="sm"
        data-testid="mockup-client-use-logo"
        className="w-full gap-2"
        onClick={() => onUse({ ...client, logo_url: main.url })}
      >
        <ImagePlus className="h-4 w-4" aria-hidden="true" />
        {other ? `Usar logo do cliente (${main.label})` : 'Usar logo do cliente'}
      </Button>
      {other && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          data-testid="mockup-client-use-logo-alt"
          className="w-full"
          onClick={() => onUse({ ...client, logo_url: other.url })}
        >
          Usar a versão {other.label}
        </Button>
      )}
    </div>
  );
}
