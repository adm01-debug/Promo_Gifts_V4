/** "Enviar ao cliente" da imagem gerada no Magic Up. */
import { useState } from 'react';
import { Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { blobDaImagem } from '@/lib/envio-cliente/imagem';
import { EnviarAoClienteDialog } from './EnviarAoClienteDialog';

interface Props {
  geracaoId: string;
  imagemUrl: string;
  produto: string | undefined;
  clienteId: string | undefined;
}

export function BotaoEnviarImagem({ geracaoId, imagemUrl, produto, clienteId }: Props) {
  const [aberto, setAberto] = useState(false);
  // a tela só é montada no primeiro clique, e fica montada para não perder o preenchido
  const [montada, setMontada] = useState(false);
  return (
    <>
      <Button
        className="w-full"
        data-testid="magic-up-enviar-cliente"
        onClick={() => {
          setMontada(true);
          setAberto(true);
        }}
      >
        <Send className="mr-2 h-4 w-4" aria-hidden="true" /> Enviar ao cliente
      </Button>
      {montada && (
        <EnviarAoClienteDialog
          open={aberto}
          onOpenChange={setAberto}
          tipo="imagem_magic_up"
          materialId={geracaoId}
          titulo={produto ?? 'Imagem Magic Up'}
          empresaInicial={clienteId}
          arquivo={() => blobDaImagem(imagemUrl)}
        />
      )}
    </>
  );
}
