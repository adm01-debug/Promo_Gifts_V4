import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, Ruler, Send } from 'lucide-react';
import { toast } from 'sonner';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import {
  hasRecentDimensionRequest,
  requestProductDimensions,
} from '@/lib/mockup/request-product-dimensions';

interface MissingDimensionsNoticeProps {
  product: { id: string; name: string; sku?: string | null };
}

export function MissingDimensionsNotice({ product }: MissingDimensionsNoticeProps) {
  const { user, isAdmin } = useAuth();
  const [sending, setSending] = useState(false);
  const [sentFor, setSentFor] = useState<string | null>(null);
  const userId = user?.id;
  const sent =
    sentFor === product.id || (!!userId && hasRecentDimensionRequest(userId, product.id));

  const request = async () => {
    if (!userId) return;
    setSending(true);
    const result = await requestProductDimensions({
      userId,
      productId: product.id,
      productName: product.name,
      sku: product.sku ?? null,
    });
    setSending(false);
    if (result === 'sent') {
      setSentFor(product.id);
      toast.success('Pedido enviado a quem cuida do cadastro.');
    } else {
      toast.error(
        result === 'no_recipient'
          ? 'Nenhum administrador encontrado para receber o pedido.'
          : 'Não foi possível enviar o pedido. Tente de novo.',
      );
    }
  };

  return (
    <Alert className="border-warning/50 bg-warning/10">
      <Ruler className="h-4 w-4 text-warning" />
      <AlertTitle>Produto sem medidas cadastradas</AlertTitle>
      <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
        <span>Sem as medidas de {product.name} o mockup não pode ser gerado.</span>
        {isAdmin ? (
          <Button asChild size="sm" variant="outline">
            <Link to={`/admin/cadastros/produto/${product.id}`}>Completar cadastro</Link>
          </Button>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={sending || sent}
            onClick={request}
          >
            {sending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="mr-2 h-4 w-4" aria-hidden="true" />
            )}
            {sent ? 'Pedido enviado' : 'Pedir cadastro das medidas'}
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}
