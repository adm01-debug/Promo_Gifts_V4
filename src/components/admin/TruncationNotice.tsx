interface TruncationNoticeProps {
  shown: number;
  limit: number;
}

/** Painel de incidente: avisa quando a consulta bateu no teto e há registros de fora. */
export function TruncationNotice({ shown, limit }: TruncationNoticeProps) {
  if (shown < limit) return null;
  return (
    <p
      role="status"
      className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-sm"
    >
      Mostrando os {limit.toLocaleString('pt-BR')} mais recentes. Há mais registros na janela: os
      totais e gráficos desta tela consideram só estes. Encurte a janela ou filtre.
    </p>
  );
}
