/**
 * "Enviar ao cliente" do orçamento: a mesma tela dos outros materiais, com a empresa do
 * próprio orçamento e o PDF da proposta que o sistema já gera.
 */
import { useQuoteViewData } from '@/pages/quotes/quote-view/useQuoteViewData';
import { generateProposalPDFv2 } from '@/utils/proposalPdfReactGenerator';
import { EnviarAoClienteDialog } from './EnviarAoClienteDialog';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  quoteId: string;
  numero: string;
  empresaId: string | null | undefined;
  contatoId: string | null | undefined;
  onEnviado: () => void;
}

export function EnviarOrcamentoDialog({ quoteId, numero, empresaId, contatoId, ...tela }: Props) {
  // mesma montagem da proposta que a tela do orçamento usa para o PDF
  const { proposalData, issuerCompany } = useQuoteViewData(quoteId);
  return (
    <EnviarAoClienteDialog
      {...tela}
      tipo="orcamento"
      materialId={quoteId}
      titulo={`Orçamento ${numero}`}
      empresaInicial={empresaId}
      contatoInicial={contatoId}
      empresaFixa
      aguarde={!proposalData || issuerCompany.isLoading ? 'Carregando o orçamento…' : null}
      arquivo={async () => {
        if (!proposalData) throw new Error('proposta_nao_carregada');
        return generateProposalPDFv2(proposalData, { isDraft: false });
      }}
    />
  );
}
