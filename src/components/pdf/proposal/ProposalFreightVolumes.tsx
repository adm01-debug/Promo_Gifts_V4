/**
 * ProposalFreightVolumes — bloco "Volumes estimados para transporte" do PDF.
 *
 * Só aparece na última página, entre os totais e as condições comerciais,
 * quando o vendedor marcou "mostrar ao cliente" (`showFreightPlanToClient`)
 * e o orçamento tem plano `ok` calculado. O cliente vê só os totais, o mesmo texto
 * que a tela mostra em "Como o cliente verá": sem caixas, códigos nem peças.
 * Cores inline, no mesmo padrão do restante da proposta.
 */
import type { FreightPlan } from '@/lib/freight';
import { formatPlanForClient } from '@/lib/freight/format';

const GREEN = '#00c853';

export function ProposalFreightVolumes({ plan }: { plan: FreightPlan }) {
  return (
    <div style={{ marginTop: '14px' }}>
      <div
        style={{
          fontFamily: "'Montserrat', sans-serif",
          fontWeight: 700,
          fontSize: '12px',
          color: GREEN,
          textTransform: 'uppercase',
          letterSpacing: '0.5px',
          marginBottom: '4px',
          paddingLeft: '2px',
        }}
      >
        Volumes estimados para transporte
      </div>
      <div
        style={{
          border: '1px solid #e0e0e0',
          borderRadius: '8px',
          padding: '12px 16px',
          backgroundColor: '#fafafa',
        }}
      >
        <div
          style={{
            fontSize: '10px',
            color: '#333',
            fontWeight: 600,
          }}
        >
          {formatPlanForClient(plan)}
        </div>
        <p
          style={{
            fontSize: '8.5px',
            color: '#999',
            fontStyle: 'italic',
            margin: '6px 0 0 0',
            lineHeight: '1.4',
          }}
        >
          Estimativa baseada nas caixas padrão da empresa.
        </p>
      </div>
    </div>
  );
}
