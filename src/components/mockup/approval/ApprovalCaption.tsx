import type { MockupApprovalData } from '@/types/mockup-approval';

export const PREVIA_INDICATIVA =
  'Prévia indicativa — o resultado final pode variar conforme o produto físico.';

/** Legenda sob a imagem do documento timbrado: como foi gerada e o aviso ao cliente. */
export function ApprovalCaption({
  layoutMode,
  color,
}: {
  layoutMode: MockupApprovalData['layoutMode'];
  color: string;
}) {
  return (
    <>
      <div
        style={{
          marginTop: '4px',
          textAlign: 'center',
          fontSize: '10px',
          color,
          textTransform: 'uppercase',
          letterSpacing: '1px',
          fontFamily: "'Montserrat', sans-serif",
          fontWeight: 600,
        }}
      >
        {layoutMode === 'ai' ? 'Gerado com IA' : 'Composição Estática'}
      </div>
      <div style={{ marginTop: '2px', textAlign: 'center', fontSize: '10px', color }}>
        {PREVIA_INDICATIVA}
      </div>
    </>
  );
}
