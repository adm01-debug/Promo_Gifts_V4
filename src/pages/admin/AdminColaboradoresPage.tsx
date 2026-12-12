/**
 * /admin/colaboradores — quem trabalha na Promo Brindes e em qual cargo.
 *
 * Fonte: banco do Departamento Pessoal (edge `dp-colaboradores-bridge`). Esta
 * tela não edita nada: cadastro de pessoa é do DP, aqui só se consulta. O
 * objetivo é responder em segundos "quem é o gerente comercial" e "esse
 * usuário do sistema é vendedor ou supervisor", que hoje só se descobre
 * abrindo o DP em outra aba.
 */
import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Briefcase, RefreshCw, Search, Users } from 'lucide-react';
import { PageSEO } from '@/components/seo/PageSEO';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useDpColaboradores, type DpColaborador } from '@/hooks/admin/useDpColaboradores';

const STATUS_LABEL: Record<string, string> = {
  ativo: 'Ativo',
  ferias: 'Férias',
  afastado: 'Afastado',
  admissao: 'Em admissão',
  desligado: 'Desligado',
};

const STATUS_CLASS: Record<string, string> = {
  ativo: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  ferias: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  afastado: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  admissao: 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
  desligado: 'bg-muted text-muted-foreground',
};

function formatarData(iso: string | null): string {
  if (!iso) return '—';
  return format(new Date(iso), 'dd/MM/yyyy', { locale: ptBR });
}

function filtrar(rows: DpColaborador[], termo: string, departamento: string): DpColaborador[] {
  const q = termo.trim().toLowerCase();
  return rows.filter((c) => {
    if (departamento !== 'todos' && c.departamento !== departamento) return false;
    if (!q) return true;
    return [c.nome, c.cargo, c.departamento, c.email, c.gestor_nome]
      .filter(Boolean)
      .some((v) => String(v).toLowerCase().includes(q));
  });
}

export default function AdminColaboradoresPage() {
  const { data, isLoading, error, refetch, isFetching } = useDpColaboradores();
  const [termo, setTermo] = useState('');
  const [departamento, setDepartamento] = useState('todos');

  const rows = useMemo(() => data ?? [], [data]);

  const departamentos = useMemo(() => {
    const set = new Set(rows.map((c) => c.departamento).filter(Boolean));
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [rows]);

  const filtrados = useMemo(
    () => filtrar(rows, termo, departamento),
    [rows, termo, departamento],
  );

  return (
    <>
      <PageSEO
        title="Colaboradores e Cargos"
        description="Quem trabalha na Promo Brindes, em qual departamento e em qual função, lido do Departamento Pessoal."
        path="/admin/colaboradores"
        noIndex
      />
      <div className="mx-auto w-full max-w-[1920px] animate-fade-in space-y-3 px-3 py-3 pb-24 sm:space-y-4 sm:px-4 sm:py-4 md:pb-6 lg:px-6 xl:px-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1
              data-testid="page-title-colaboradores"
              className="font-display text-2xl font-bold text-foreground"
            >
              Colaboradores e Cargos
            </h1>
            <p className="text-muted-foreground">
              Lido do Departamento Pessoal. Cadastro e alteração são feitos lá; aqui é consulta.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            data-testid="btn-refresh-colaboradores"
          >
            <RefreshCw className={`mr-2 h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
            Atualizar
          </Button>
        </div>

        {error ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              Não foi possível ler os colaboradores agora. O Departamento Pessoal pode estar
              indisponível ou a integração ainda não foi configurada.
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <Card>
                <CardContent className="flex items-center gap-3 py-4">
                  <Users className="h-5 w-5 text-primary" />
                  <div>
                    <p className="text-xs text-muted-foreground">Colaboradores ativos</p>
                    <p className="text-2xl font-semibold tabular-nums">{rows.length}</p>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="flex items-center gap-3 py-4">
                  <Briefcase className="h-5 w-5 text-primary" />
                  <div>
                    <p className="text-xs text-muted-foreground">Departamentos</p>
                    <p className="text-2xl font-semibold tabular-nums">{departamentos.length}</p>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="flex items-center gap-3 py-4">
                  <Users className="h-5 w-5 text-primary" />
                  <div>
                    <p className="text-xs text-muted-foreground">Exibindo</p>
                    <p className="text-2xl font-semibold tabular-nums">{filtrados.length}</p>
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[220px] flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={termo}
                  onChange={(e) => setTermo(e.target.value)}
                  placeholder="Buscar por nome, cargo, e-mail ou gestor..."
                  className="pl-9"
                  data-testid="input-busca-colaboradores"
                />
              </div>
              <Select value={departamento} onValueChange={setDepartamento}>
                <SelectTrigger className="w-[220px]" data-testid="select-departamento">
                  <SelectValue placeholder="Departamento" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos os departamentos</SelectItem>
                  {departamentos.map((d) => (
                    <SelectItem key={d} value={d}>
                      {d}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nome</TableHead>
                      <TableHead>Cargo</TableHead>
                      <TableHead>Departamento</TableHead>
                      <TableHead>Gestor</TableHead>
                      <TableHead>Situação</TableHead>
                      <TableHead>Admissão</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {isLoading ? (
                      <TableRow>
                        <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                          Carregando colaboradores...
                        </TableCell>
                      </TableRow>
                    ) : filtrados.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                          Nenhum colaborador encontrado com esse filtro.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filtrados.map((c) => (
                        <TableRow key={`${c.email ?? c.nome}-${c.cargo}`}>
                          <TableCell>
                            <p className="font-medium">{c.nome}</p>
                            {c.email && (
                              <p className="text-xs text-muted-foreground">{c.email}</p>
                            )}
                          </TableCell>
                          <TableCell>{c.cargo}</TableCell>
                          <TableCell>{c.departamento}</TableCell>
                          <TableCell className="text-muted-foreground">
                            {c.gestor_nome ?? '—'}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="secondary"
                              className={STATUS_CLASS[c.status] ?? ''}
                            >
                              {STATUS_LABEL[c.status] ?? c.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="tabular-nums text-muted-foreground">
                            {formatarData(c.data_admissao)}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </>
  );
}
