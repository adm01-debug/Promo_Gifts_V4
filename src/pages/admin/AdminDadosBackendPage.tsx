import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Database, Search } from 'lucide-react';

import { BackendDataTableView } from '@/components/admin/backend-data/BackendDataTableView';
import { PageSEO } from '@/components/seo/PageSEO';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  BACKEND_DATA_GROUPS,
  BACKEND_DATA_TABLES,
  findBackendTable,
} from '@/lib/backend-data/registry';
import { cn } from '@/lib/utils';

export default function AdminDadosBackendPage() {
  const [params, setParams] = useSearchParams();
  const [filtro, setFiltro] = useState('');
  const selecionada = findBackendTable(params.get('tabela'));

  const grupos = useMemo(() => {
    const termo = filtro.trim().toLowerCase();
    return BACKEND_DATA_GROUPS.map((g) => ({
      ...g,
      tabelas: BACKEND_DATA_TABLES.filter(
        (t) =>
          t.grupo === g.id &&
          (!termo ||
            t.titulo.toLowerCase().includes(termo) ||
            t.tabela.includes(termo) ||
            t.descricao.toLowerCase().includes(termo)),
      ),
    })).filter((g) => g.tabelas.length > 0);
  }, [filtro]);

  return (
    <>
      <PageSEO
        title="Dados do backend"
        description="Consulte as tabelas de apoio do banco: cadastros, pipeline, segurança e catálogo."
        path="/admin/dados-backend"
      />
      <div className="container mx-auto max-w-7xl space-y-4 px-4 py-6">
        <header className="flex items-center gap-2">
          <Database className="h-6 w-6 text-primary" />
          <div>
            <h1 className="text-2xl font-semibold">Dados do backend</h1>
            <p className="text-sm text-muted-foreground">
              {BACKEND_DATA_TABLES.length} tabelas de apoio, somente leitura. Campos sensíveis
              (tokens, senhas, hashes) nunca aparecem.
            </p>
          </div>
        </header>

        <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
          <aside className="space-y-2">
            <div className="relative">
              <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={filtro}
                onChange={(e) => setFiltro(e.target.value)}
                placeholder="Filtrar tabelas…"
                className="pl-8"
                aria-label="Filtrar tabelas"
              />
            </div>
            <ScrollArea className="h-[calc(100vh-14rem)] rounded-md border p-2">
              {grupos.length === 0 && (
                <p className="p-3 text-sm text-muted-foreground">Nenhuma tabela encontrada.</p>
              )}
              {grupos.map((g) => (
                <section key={g.id} className="mb-3" aria-label={g.titulo}>
                  <h2 className="px-2 text-xs font-semibold uppercase text-muted-foreground">
                    {g.titulo}
                  </h2>
                  <ul>
                    {g.tabelas.map((t) => (
                      <li key={t.tabela}>
                        <button
                          type="button"
                          onClick={() => setParams({ tabela: t.tabela })}
                          className={cn(
                            'w-full rounded px-2 py-1.5 text-left text-sm hover:bg-accent',
                            selecionada?.tabela === t.tabela && 'bg-accent font-medium',
                          )}
                          data-testid={`backend-item-${t.tabela}`}
                        >
                          {t.titulo}
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </ScrollArea>
          </aside>

          <main>
            {selecionada ? (
              <BackendDataTableView config={selecionada} />
            ) : (
              <div className="rounded-md border p-8 text-center text-sm text-muted-foreground">
                Escolha uma tabela na lista para ver os registros.
              </div>
            )}
          </main>
        </div>
      </div>
    </>
  );
}
