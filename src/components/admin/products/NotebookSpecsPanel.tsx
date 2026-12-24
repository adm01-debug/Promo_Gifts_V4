/**
 * NotebookSpecsPanel — cadastro de caderno (papel, capa, encadernação).
 *
 * POR QUE EXISTE: `public.vw_product_notebook_complete` tem 896 produtos em
 * produção e nenhuma tela a lia. O que o cliente pergunta num caderno
 * personalizado — formato, gramatura, pauta, cor do papel, encadernação, tipo
 * e material de capa, acabamento — só existia no banco.
 *
 * A tela mostra a especificação E o buraco: a contagem por campo preenchido
 * aponta onde o cadastro está incompleto, que é o que impede orçar.
 */
import { useMemo, useState } from 'react';
import { AlertTriangle, BookOpen, Leaf, RefreshCw, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useNotebookSpecs, type NotebookSpecRow } from '@/hooks/products/useNotebookSpecs';

const integer = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

/** Campos sem os quais o caderno não dá para orçar com segurança. */
const CAMPOS_ESSENCIAIS = [
  { key: 'format_name', label: 'Formato' },
  { key: 'weight_gsm', label: 'Gramatura' },
  { key: 'ruling_name', label: 'Pauta' },
  { key: 'binding_name', label: 'Encadernação' },
  { key: 'cover_material_name', label: 'Material da capa' },
] as const;

type CampoEssencial = (typeof CAMPOS_ESSENCIAIS)[number]['key'];

function preenchido(row: NotebookSpecRow, key: CampoEssencial): boolean {
  const value = row[key];
  return value !== null && value !== undefined && value !== '';
}

export function especificacaoIncompleta(row: NotebookSpecRow): boolean {
  return CAMPOS_ESSENCIAIS.some((campo) => !preenchido(row, campo.key));
}

export function resumirNotebookSpecs(rows: NotebookSpecRow[]) {
  const total = rows.length;
  const porCampo = CAMPOS_ESSENCIAIS.map((campo) => ({
    key: campo.key,
    label: campo.label,
    preenchidos: rows.filter((row) => preenchido(row, campo.key)).length,
  }));
  return {
    total,
    incompletos: rows.filter(especificacaoIncompleta).length,
    revisados: rows.filter((row) => row.manually_reviewed === true).length,
    porCampo,
  };
}

function texto(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  return String(value);
}

function formatoCompleto(row: NotebookSpecRow): string {
  const nome = row.format_name;
  const temMedida = row.width_cm !== null && row.height_cm !== null;
  if (!nome && !temMedida) return '—';
  if (nome && temMedida) return `${nome} (${row.width_cm}×${row.height_cm} cm)`;
  if (nome) return nome;
  return `${row.width_cm}×${row.height_cm} cm`;
}

function papelCompleto(row: NotebookSpecRow): string {
  const partes: string[] = [];
  if (row.weight_gsm !== null) partes.push(`${row.weight_gsm} g/m²`);
  else if (row.weight_description) partes.push(row.weight_description);
  if (row.ruling_name) partes.push(row.ruling_name);
  if (row.paper_color_name) partes.push(row.paper_color_name);
  if (row.sheet_count !== null) partes.push(`${integer.format(row.sheet_count)} folhas`);
  return partes.length > 0 ? partes.join(' · ') : '—';
}

function capaCompleta(row: NotebookSpecRow): string {
  const partes = [row.cover_type_name, row.cover_material_name, row.cover_finish_name].filter(
    (parte): parte is string => Boolean(parte),
  );
  return partes.length > 0 ? partes.join(' · ') : '—';
}

function encadernacaoCompleta(row: NotebookSpecRow): string {
  if (!row.binding_name) return '—';
  return row.binding_color_name
    ? `${row.binding_name} · ${row.binding_color_name}`
    : row.binding_name;
}

export function NotebookSpecsPanel() {
  const [busca, setBusca] = useState('');
  const [soIncompletos, setSoIncompletos] = useState(false);
  const { rows, isLoading, error, refetch } = useNotebookSpecs();

  const resumo = useMemo(() => resumirNotebookSpecs(rows), [rows]);

  const visiveis = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return rows.filter((row) => {
      if (soIncompletos && !especificacaoIncompleta(row)) return false;
      if (!termo) return true;
      return (
        (row.product_name ?? '').toLowerCase().includes(termo) ||
        (row.sku ?? '').toLowerCase().includes(termo) ||
        (row.supplier_name ?? '').toLowerCase().includes(termo)
      );
    });
  }, [rows, busca, soIncompletos]);

  return (
    <Card data-testid="notebook-specs-panel">
      <CardHeader className="pb-2">
        <CardTitle className="flex flex-wrap items-center gap-2 text-sm">
          <BookOpen className="h-4 w-4 text-muted-foreground" />
          Especificação de caderno
          <span className="text-[11px] font-normal text-muted-foreground">
            papel, capa e encadernação por produto — e o que falta preencher
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {error ? (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Não foi possível carregar as especificações: {error.message}
            </span>
            <Button
              size="sm"
              variant="outline"
              onClick={refetch}
              data-testid="notebook-specs-retry"
            >
              <RefreshCw className="mr-1 h-3 w-3" /> Tentar de novo
            </Button>
          </div>
        ) : isLoading ? (
          <div className="space-y-2" data-testid="notebook-specs-loading">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
        ) : resumo.total === 0 ? (
          <p className="text-xs text-muted-foreground" data-testid="notebook-specs-empty">
            Nenhum produto com especificação de caderno cadastrada.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              <span data-testid="notebook-specs-total">
                {integer.format(resumo.total)} cadernos
              </span>
              {resumo.porCampo.map((campo) => {
                const faltam = resumo.total - campo.preenchidos;
                return (
                  <span
                    key={campo.key}
                    className={`rounded-full border px-2 py-0.5 ${
                      faltam > 0
                        ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                        : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {campo.label}: {integer.format(campo.preenchidos)}/
                    {integer.format(resumo.total)}
                  </span>
                );
              })}
              <span className="flex items-center gap-1">
                <ShieldCheck className="h-3 w-3" />
                {integer.format(resumo.revisados)} revisados à mão
              </span>
              <button
                type="button"
                onClick={() => setSoIncompletos((v) => !v)}
                aria-pressed={soIncompletos}
                data-testid="notebook-specs-toggle-incompletos"
                className={`ml-auto rounded-full border px-2 py-0.5 transition-opacity hover:opacity-80 ${
                  soIncompletos
                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                    : 'border-border/60'
                }`}
              >
                só incompletos: {integer.format(resumo.incompletos)}
              </button>
            </div>

            <Input
              value={busca}
              onChange={(event) => setBusca(event.target.value)}
              placeholder="Filtrar por produto, SKU ou fornecedor…"
              className="h-8 text-xs"
              aria-label="Filtrar especificações de caderno"
            />

            <div className="overflow-x-auto">
              <table className="w-full text-xs" aria-label="Especificação de caderno por produto">
                <thead className="text-left text-muted-foreground">
                  <tr className="border-b">
                    <th scope="col" className="py-1 pr-3 font-medium">
                      Produto
                    </th>
                    <th scope="col" className="py-1 pr-3 font-medium">
                      Formato
                    </th>
                    <th scope="col" className="py-1 pr-3 font-medium">
                      Papel
                    </th>
                    <th scope="col" className="py-1 pr-3 font-medium">
                      Encadernação
                    </th>
                    <th scope="col" className="py-1 pr-3 font-medium">
                      Capa
                    </th>
                    <th scope="col" className="py-1 font-medium">
                      Fornecedor
                    </th>
                  </tr>
                </thead>
                <tbody data-testid="notebook-specs-rows">
                  {visiveis.map((row) => (
                    <tr
                      key={row.product_id ?? row.sku ?? row.product_name}
                      className="border-b last:border-0"
                    >
                      <td className="py-1 pr-3">
                        <span className="font-medium">{texto(row.product_name)}</span>
                        <span className="block text-[10px] text-muted-foreground">
                          {texto(row.sku)}
                          {row.is_eco_friendly ? (
                            <Badge variant="secondary" className="ml-1 gap-1 px-1 py-0 text-[9px]">
                              <Leaf className="h-2.5 w-2.5" /> eco
                            </Badge>
                          ) : null}
                        </span>
                      </td>
                      <td className="py-1 pr-3">{formatoCompleto(row)}</td>
                      <td className="py-1 pr-3">{papelCompleto(row)}</td>
                      <td className="py-1 pr-3">{encadernacaoCompleta(row)}</td>
                      <td className="py-1 pr-3">{capaCompleta(row)}</td>
                      <td className="py-1">{texto(row.supplier_name)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {visiveis.length === 0 && (
                <p
                  className="py-3 text-xs text-muted-foreground"
                  data-testid="notebook-specs-sem-resultado"
                >
                  Nenhum caderno para esse filtro.
                </p>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
