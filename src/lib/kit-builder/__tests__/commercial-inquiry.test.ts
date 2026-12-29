import { describe, expect, it } from 'vitest';
import {
  buildCommercialInquiryMessage,
  buildCommercialInquiryUrl,
  type CommercialInquiryItem,
} from '../commercial-inquiry';

const items: CommercialInquiryItem[] = [
  { name: 'Caneca Porcelana', quantity: 50 },
  { name: 'Caneta Metal', quantity: 0 },
  { name: 'Squeeze 500ml', quantity: 20 },
];

describe('buildCommercialInquiryMessage', () => {
  it('leva a composição do kit e o motivo de caixa incompatível', () => {
    const message = buildCommercialInquiryMessage({ kitName: 'Kit Dia das Mães', items });

    expect(message).toContain('*Kit Dia das Mães*');
    expect(message).toContain('nenhuma caixa atende à composição atual do meu kit');
    expect(message).toContain('• 50x Caneca Porcelana');
    expect(message).toContain('• 20x Squeeze 500ml');
    // Linha com quantidade 0 não entra na mensagem.
    expect(message).not.toContain('Caneta Metal');
  });

  it('usa "Kit Personalizado" quando o kit não tem nome e avisa quando está vazio', () => {
    const message = buildCommercialInquiryMessage({ items: [] });

    expect(message).toContain('*Kit Personalizado*');
    expect(message).toContain('kit ainda sem itens na composição');
  });

  it('aceita motivo livre (custom)', () => {
    const message = buildCommercialInquiryMessage({
      reason: 'custom',
      customReason: 'preciso de uma caixa sob medida',
    });

    expect(message).toContain('preciso de uma caixa sob medida');
  });
});

describe('buildCommercialInquiryUrl', () => {
  it('gera link do WhatsApp com a mensagem codificada', () => {
    const url = buildCommercialInquiryUrl('Olá! *Kit*');

    expect(url.startsWith('https://wa.me/?text=')).toBe(true);
    expect(decodeURIComponent(url.split('text=')[1])).toBe('Olá! *Kit*');
  });
});
