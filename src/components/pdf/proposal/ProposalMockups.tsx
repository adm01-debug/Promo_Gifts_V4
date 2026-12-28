/**
 * Prévias de personalização anexadas aos itens, em folhas próprias no fim da
 * proposta (não mexem na paginação da tabela de produtos).
 */
import { useEffect, useMemo, useState } from 'react';
import { PREVIA_INDICATIVA } from '@/components/mockup/approval/ApprovalCaption';
import { signProposalMockup } from '@/lib/quotes/proposalMockups';
import type { ProposalItem } from '../ProposalHtmlTemplate';

export interface ProposalMockupEntry {
  src: string;
  name: string;
  color?: string;
}

const PER_PAGE = 4;

/**
 * Itens já preparados para o PDF trazem `mockupImages`; na tela o endereço de cada
 * anexo (`mockupPaths`) é assinado aqui.
 */
export function useProposalMockupPages(items: ProposalItem[]): ProposalMockupEntry[][] {
  const pending = items.some((item) => !item.mockupImages && item.mockupPaths?.length);
  const [signed, setSigned] = useState<{ items: ProposalItem[]; entries: ProposalMockupEntry[] }>();

  useEffect(() => {
    if (!pending) return undefined;
    let active = true;
    const load = async () => {
      const perItem = await Promise.all(
        items.map(async (item) => {
          const sources =
            item.mockupImages ??
            (await Promise.all(Array.from(new Set(item.mockupPaths), signProposalMockup)));
          return sources.flatMap((src) =>
            src ? [{ src, name: item.name, color: item.color }] : [],
          );
        }),
      );
      if (active) setSigned({ items, entries: perItem.flat() });
    };
    load();
    return () => {
      active = false;
    };
  }, [items, pending]);

  return useMemo(() => {
    const ready = items.flatMap((item) =>
      (item.mockupImages ?? []).map((src) => ({ src, name: item.name, color: item.color })),
    );
    const entries = pending ? (signed?.items === items ? signed.entries : []) : ready;
    return Array.from({ length: Math.ceil(entries.length / PER_PAGE) }, (_, page) =>
      entries.slice(page * PER_PAGE, (page + 1) * PER_PAGE),
    );
  }, [items, pending, signed]);
}

function MockupCard({ entry }: { entry: ProposalMockupEntry }) {
  const [broken, setBroken] = useState(false);
  if (broken) return null;
  return (
    <figure style={{ width: '351px', margin: 0 }}>
      <img
        src={entry.src}
        alt={`Prévia da personalização de ${entry.name}`}
        crossOrigin="anonymous"
        loading="eager"
        onError={() => setBroken(true)}
        style={{
          width: '351px',
          height: '351px',
          objectFit: 'contain',
          border: '1px solid #e0e0e0',
          boxSizing: 'border-box',
        }}
      />
      <figcaption
        style={{ marginTop: '4px', fontSize: '11px', textAlign: 'center', color: '#333' }}
      >
        {entry.color ? `${entry.name} — ${entry.color}` : entry.name}
      </figcaption>
    </figure>
  );
}

export function ProposalMockupGrid({ entries }: { entries: ProposalMockupEntry[] }) {
  return (
    <section data-testid="proposal-mockups" style={{ marginTop: '8px' }}>
      <h2
        style={{
          margin: '0 0 4px',
          fontFamily: "'Montserrat', sans-serif",
          fontSize: '14px',
          fontWeight: 700,
          textTransform: 'uppercase',
          color: '#111',
        }}
      >
        Prévia da personalização
      </h2>
      <p style={{ margin: '0 0 12px', fontSize: '10px', color: '#666' }}>{PREVIA_INDICATIVA}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '20px' }}>
        {entries.map((entry) => (
          <MockupCard key={`${entry.name}|${entry.src}`} entry={entry} />
        ))}
      </div>
    </section>
  );
}
