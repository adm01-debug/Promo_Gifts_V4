import { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

interface MockupHistoryPreviewProps {
  mockup: {
    product_name: string | null;
    mockup_url: string | null;
    layout_url: string | null;
    annotations: string[];
  };
  onClose: () => void;
}

/** Ampliação de um mockup do histórico, alternando entre a imagem e a ficha gravada. */
export function MockupHistoryPreview({ mockup, onClose }: MockupHistoryPreviewProps) {
  const [mode, setMode] = useState<'image' | 'sheet'>('image');
  const source = mode === 'sheet' ? mockup.layout_url : mockup.mockup_url;
  const name = mockup.product_name || 'mockup';

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[95vh] max-w-3xl overflow-auto">
        <DialogTitle>{name}</DialogTitle>
        <DialogDescription>
          {mockup.layout_url
            ? 'Alterne entre a imagem gerada e a ficha de aprovação.'
            : 'Este mockup não tem ficha de aprovação gravada.'}
        </DialogDescription>
        <Tabs value={mode} onValueChange={(v) => setMode(v === 'sheet' ? 'sheet' : 'image')}>
          <TabsList>
            <TabsTrigger value="image">Imagem</TabsTrigger>
            <TabsTrigger value="sheet" disabled={!mockup.layout_url}>
              Ficha
            </TabsTrigger>
          </TabsList>
        </Tabs>
        {mockup.annotations.length > 0 && (
          <ol className="list-decimal space-y-1 pl-5 text-sm" aria-label="Anotações do mockup">
            {mockup.annotations.map((text, index) => (
              <li key={`${index}-${text}`}>{text}</li>
            ))}
          </ol>
        )}
        {source && (
          <img
            src={source}
            alt={mode === 'sheet' ? `Ficha de ${name}` : `Imagem de ${name}`}
            className="mx-auto max-h-[70vh] w-auto rounded border object-contain"
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
