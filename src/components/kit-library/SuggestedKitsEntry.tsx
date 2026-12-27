/** Entradas da aba "Sugeridos": só aparecem quando há kit em destaque ativo. */
import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { TabsTrigger } from '@/components/ui/tabs';

export function SuggestedKitsTab({ count }: { count: number }) {
  return (
    <TabsTrigger value="suggested" className="gap-2">
      <Sparkles className="h-4 w-4" /> Sugeridos
      <span className="ml-1 text-[10px] opacity-60">({count})</span>
    </TabsTrigger>
  );
}

export function SeeTemplatesButton({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="outline" onClick={onClick} className="gap-2">
      <Sparkles className="h-4 w-4" /> Ver templates
    </Button>
  );
}
