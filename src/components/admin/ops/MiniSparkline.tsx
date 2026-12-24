import type { ReactElement } from 'react';

interface MiniSparklineProps {
  /** Valores na ordem do tempo (mais antigo primeiro). */
  values: number[];
  label: string;
  width?: number;
  height?: number;
  /** Fixa o piso do eixo (ex.: 0 para percentuais); sem isto usa o mínimo dos dados. */
  min?: number;
  /** Fixa o teto do eixo (ex.: 100 para percentuais); sem isto usa o máximo dos dados. */
  max?: number;
  className?: string;
}

/** Mini gráfico de linha em SVG puro (sem libs), para cartões de painel. */
export function MiniSparkline({
  values,
  label,
  width = 160,
  height = 40,
  min,
  max,
  className = 'text-primary',
}: MiniSparklineProps): ReactElement | null {
  const finite = values.filter((value) => Number.isFinite(value));
  if (finite.length < 2) return null;

  const lo = min ?? Math.min(...finite);
  const hi = max ?? Math.max(...finite);
  const span = hi - lo || 1;
  const pad = 2;
  const step = (width - pad * 2) / (finite.length - 1);
  const points = finite
    .map((value, index) => {
      const x = pad + index * step;
      const y =
        height - pad - ((Math.min(Math.max(value, lo), hi) - lo) / span) * (height - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      className={className}
    >
      <polyline
        points={points}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}
