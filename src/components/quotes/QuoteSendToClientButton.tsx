/**
 * "Enviar ao cliente" fica desligado enquanto o banco não tem onde registrar o envio.
 * O diálogo completo volta com a migration do envio de orçamento (#6023).
 */
import { Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Quote } from '@/hooks/quotes';

const SENDABLE = ['pending', 'sent', 'viewed'];

export function QuoteSendToClientButton({ status }: { status: Quote['status'] }) {
  if (!SENDABLE.includes(status)) return null;

  return (
    <Button
      disabled
      data-testid="quote-send-client"
      className="h-6 gap-1.5 rounded-full px-2.5 text-[11px]"
    >
      <Send className="h-3 w-3" aria-hidden="true" />
      Envio em preparação
    </Button>
  );
}
