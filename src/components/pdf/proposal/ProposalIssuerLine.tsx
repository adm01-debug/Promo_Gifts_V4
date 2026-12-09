import type { CSSProperties } from 'react';
import { issuerFooterText } from '@/lib/quotes/issuerCompany';
import { PDF_TOKENS } from '../ProposalStyles';
import type { ProposalTemplateData } from '../ProposalHtmlTemplate';

/**
 * Empresa que vai faturar (razão social + CNPJ) no rodapé da proposta.
 *
 * DD-133 (decisão do dono, 08/12/2026): vem da empresa escolhida no orçamento; sem escolha
 * não renderiza nada (rodapé sem CNPJ e sem razão social).
 */
const PRINT_STYLE: CSSProperties = {
  position: 'absolute',
  bottom: '4px',
  left: '50px',
  fontSize: '9px',
  color: PDF_TOKENS.textMuted,
};

export function ProposalIssuerLine({
  data,
  variant = 'page',
}: {
  data: ProposalTemplateData;
  /** `page`: linha no rodapé da página do PDF. `print`: versão de impressão (FooterSection). */
  variant?: 'page' | 'print';
}) {
  const text = issuerFooterText(data.issuer);
  if (!text) return null;
  return (
    <span
      data-testid="proposal-issuer-footer"
      style={variant === 'print' ? PRINT_STYLE : undefined}
    >
      {text}
    </span>
  );
}
