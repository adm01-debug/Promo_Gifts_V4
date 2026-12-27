/** Quanto falta no cadastro, por fornecedor e campo, com os produtos para corrigir. */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  CAMPOS_COM_LACUNA,
  LACUNAS_POR_PAGINA,
  useCatalogGapList,
  useCatalogGapSummary,
  type CampoComLacuna,
} from '@/hooks/products/useCatalogGaps';

const inteiro = new Intl.NumberFormat('pt-BR');

interface Selecao {
  campo: CampoComLacuna;
  fornecedorId: string | null;
  pagina: number;
}

function Erro({ texto, tentar }: { texto: string; tentar: () => unknown }) {
  return (
    <div role="alert" className="flex items-center gap-3 text-sm text-destructive">
      {texto}
      <Button size="sm" variant="outline" onClick={() => tentar()}>
        Tentar de novo
      </Button>
    </div>
  );
}

export function CatalogGapsPanel() {
  const resumo = useCatalogGapSummary();
  const [selecao, setSelecao] = useState<Selecao>({ campo: 'area', fornecedorId: null, pagina: 1 });
  const lista = useCatalogGapList(selecao.campo, selecao.fornecedorId, selecao.pagina);

  const fornecedores = resumo.data ?? [];
  const nomeDoFornecedor = fornecedores.find((f) => f.id === selecao.fornecedorId)?.nome;
  const rotulo = CAMPOS_COM_LACUNA.find((c) => c.campo === selecao.campo)?.rotulo;
  const total = lista.data?.total ?? 0;
  const paginas = Math.max(1, Math.ceil(total / LACUNAS_POR_PAGINA));

  const celula = (campo: CampoComLacuna, fornecedorId: string | null, quantos: number) => {
    const marcada = selecao.campo === campo && selecao.fornecedorId === fornecedorId;
    return (
      <td key={campo} className="py-1 pr-3 text-right">
        <Button
          size="sm"
          variant={marcada ? 'default' : 'ghost'}
          aria-pressed={marcada}
          className="h-7 tabular-nums"
          onClick={() => setSelecao({ campo, fornecedorId, pagina: 1 })}
        >
          {inteiro.format(quantos)}
        </Button>
      </td>
    );
  };

  return (
    <Card data-testid="catalog-gaps-panel">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">O que falta por fornecedor</CardTitle>
        <CardDescription>
          Produtos ativos. Clique em um número para ver os produtos e abrir o cadastro.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {resumo.isError ? (
          <Erro texto="Não foi possível contar as lacunas." tentar={resumo.refetch} />
        ) : resumo.isLoading ? (
          <Skeleton className="h-40 w-full" />
        ) : fornecedores.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum produto ativo com fornecedor.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs" aria-label="Lacunas por fornecedor e campo">
              <thead className="text-muted-foreground">
                <tr className="border-b">
                  <th scope="col" className="py-1 pr-3 text-left font-medium">
                    Fornecedor
                  </th>
                  <th scope="col" className="py-1 pr-3 text-right font-medium">
                    Ativos
                  </th>
                  {CAMPOS_COM_LACUNA.map((c) => (
                    <th key={c.campo} scope="col" className="py-1 pr-3 text-right font-medium">
                      {c.rotulo}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {fornecedores.map((f) => (
                  <tr key={f.id} className="border-b">
                    <th scope="row" className="py-1 pr-3 text-left font-medium">
                      {f.nome}
                    </th>
                    <td className="py-1 pr-3 text-right tabular-nums">
                      {inteiro.format(f.ativos)}
                    </td>
                    {CAMPOS_COM_LACUNA.map((c) => celula(c.campo, f.id, f.faltas[c.campo]))}
                  </tr>
                ))}
                <tr className="font-semibold">
                  <th scope="row" className="py-1 pr-3 text-left">
                    Todos
                  </th>
                  <td className="py-1 pr-3 text-right tabular-nums">
                    {inteiro.format(fornecedores.reduce((s, f) => s + f.ativos, 0))}
                  </td>
                  {CAMPOS_COM_LACUNA.map((c) =>
                    celula(
                      c.campo,
                      null,
                      fornecedores.reduce((s, f) => s + f.faltas[c.campo], 0),
                    ),
                  )}
                </tr>
              </tbody>
            </table>
          </div>
        )}

        <div className="space-y-2">
          <h3 className="text-sm font-medium">
            {rotulo} · {nomeDoFornecedor ?? 'todos os fornecedores'}
          </h3>
          {lista.isError ? (
            <Erro texto="Não foi possível listar os produtos." tentar={lista.refetch} />
          ) : lista.isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : total === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum produto com essa lacuna.</p>
          ) : (
            <>
              <ul className="divide-y text-sm">
                {lista.data?.produtos.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-1">
                    <span className="truncate">
                      {p.name}
                      <span className="ml-2 text-xs text-muted-foreground">{p.sku}</span>
                    </span>
                    <Link
                      to={`/admin/cadastros/produto/${p.id}`}
                      className="shrink-0 text-xs text-primary underline-offset-2 hover:underline"
                      aria-label={`Editar ${p.name}`}
                    >
                      Editar
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  Página {selecao.pagina} de {inteiro.format(paginas)} · {inteiro.format(total)}{' '}
                  produto(s)
                </span>
                <span className="flex gap-1">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={selecao.pagina <= 1}
                    onClick={() => setSelecao((s) => ({ ...s, pagina: s.pagina - 1 }))}
                  >
                    Anterior
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={selecao.pagina >= paginas}
                    onClick={() => setSelecao((s) => ({ ...s, pagina: s.pagina + 1 }))}
                  >
                    Próxima
                  </Button>
                </span>
              </div>
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
