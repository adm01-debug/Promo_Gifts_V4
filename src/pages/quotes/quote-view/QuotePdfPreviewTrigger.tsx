import type { ComponentProps } from 'react';
import { Eye } from 'lucide-react';
import { Button } from '@/components/ui/button';

/**
 * Botão que abre o preview da proposta para exportar o PDF. Vai dentro de
 * `<DialogTrigger asChild>`: repassa props e ref para o clique abrir o diálogo.
 */
export function QuotePdfPreviewTrigger(props: ComponentProps<typeof Button>) {
  return (
    <Button
      {...props}
      variant="outline"
      data-testid="pdf-preview-trigger"
      aria-label="Abrir preview da proposta para exportar PDF"
      className="group relative h-6 min-w-[78px] animate-[preview-breath_6s_ease-in-out_infinite] justify-center gap-1.5 overflow-hidden rounded-full border-primary/40 px-2.5 text-[11px] shadow-[0_0_6px_hsl(var(--primary)/0.2)] transition-all duration-500 before:absolute before:inset-0 before:translate-x-[-120%] before:rounded-full before:bg-[linear-gradient(110deg,transparent_30%,hsl(var(--primary)/0.35)_50%,transparent_70%)] before:transition-transform before:duration-700 before:ease-out after:absolute after:inset-0 after:animate-[preview-breath-border_6s_ease-in-out_infinite] after:rounded-full after:border after:border-primary/25 hover:animate-none hover:border-primary hover:bg-primary/10 hover:shadow-[0_0_14px_hsl(var(--primary)/0.5)] hover:before:translate-x-[120%] hover:after:animate-none hover:after:border-primary/0 focus-visible:animate-none focus-visible:shadow-[0_0_14px_hsl(var(--primary)/0.5)] focus-visible:after:animate-none motion-reduce:animate-none after:motion-reduce:animate-none"
    >
      <Eye className="relative z-10 h-3 w-3 text-primary transition-transform duration-300 group-hover:scale-125 group-hover:drop-shadow-[0_0_4px_hsl(var(--primary))]" />
      <span className="relative z-10 tracking-wide">Preview</span>
    </Button>
  );
}
