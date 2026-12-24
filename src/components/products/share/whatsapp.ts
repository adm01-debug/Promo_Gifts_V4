import { buildZappConversaUrl } from '@/lib/zapp-web';

export function openWhatsAppShare({ message, phone }: { message: string; phone?: string | null }): {
  url: string;
  opened: boolean;
} {
  // Com telefone, a conversa vai para o Zapp Web V2 (caixa de entrada da
  // empresa). Sem telefone, segue o `wa.me/?text=`: e o compartilhamento em que
  // o usuario escolhe o destinatario na hora, e o Zapp precisa de um numero.
  const url =
    buildZappConversaUrl(phone, { texto: message }) ??
    `https://wa.me/?text=${encodeURIComponent(message)}`;

  let opened = false;
  if (typeof window !== 'undefined') {
    const win = window.open(url, '_blank', 'noopener,noreferrer');
    opened = win !== null;

    // Fallback: if popup was blocked, try location redirect
    if (!opened) {
      try {
        window.location.href = url;
        opened = true;
      } catch {
        // silently fail — caller should show toast
      }
    }
  }

  return { url, opened };
}
