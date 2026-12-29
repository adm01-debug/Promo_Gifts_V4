import type { TemplateEntry } from '../components/templates/TemplateRegistry';

/** Regras que a paginação aplica a qualquer revista deste template. */
function pageRules(productsPerPage: number): string[] {
  return [
    'Abre com a capa e fecha com a contracapa.',
    productsPerPage === 1
      ? 'Cada produto ocupa uma página.'
      : `Até ${productsPerPage} produtos por página; o que passar vai para a página seguinte.`,
    'Com "Agrupar por categoria", cada categoria ganha uma página de seção antes dos produtos.',
    'Em páginas estruturadas, dá para incluir seção e institucional (até 200 páginas).',
  ];
}

export function TemplatePaletteAndRules({ entry }: { entry: TemplateEntry }) {
  return (
    <>
      <section className="mt-5" aria-label="Paleta de cores">
        <h4 className="text-[14px] font-semibold text-foreground">Paleta de cores</h4>
        <div className="mt-2.5 flex items-center gap-3">
          <div
            className="flex items-center gap-1.5"
            role="img"
            aria-label={`Paleta: primária ${entry.defaultColors.primary}, secundária ${entry.defaultColors.secondary}, texto ${entry.defaultColors.text}`}
          >
            {(['primary', 'secondary', 'text'] as const).map((k) => (
              <span
                key={k}
                aria-hidden
                className="h-7 w-7 rounded-full ring-1 ring-border-strong"
                style={{ background: entry.defaultColors[k] }}
                title={`${k}: ${entry.defaultColors[k]}`}
              />
            ))}
          </div>
          <span aria-hidden className="h-7 w-px bg-border-strong" />
          <p className="text-[11px] leading-snug text-muted-foreground">
            Paleta padrão do template — substituída pelas cores do cliente na etapa Identidade.
          </p>
        </div>
      </section>
      <section className="mt-5" aria-label="Regras de páginas">
        <h4 className="text-[14px] font-semibold text-foreground">Regras de páginas</h4>
        <ul className="m-0 mt-2.5 list-disc space-y-1.5 pl-4 text-[12px] leading-snug text-muted-foreground">
          {pageRules(entry.productsPerPage).map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      </section>
    </>
  );
}
