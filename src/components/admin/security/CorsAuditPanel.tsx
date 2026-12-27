import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Globe, ShieldAlert, ShieldCheck, Loader2, Play } from 'lucide-react';
import { invokeEdge } from '@/lib/edge/safeInvokeCall';
import { toast } from 'sonner';
import { toErrorMessage } from '@/lib/to-error-message';

interface SnapshotFunction {
  name: string;
  mode: 'inline' | 'none' | 'shared';
  allowHeaders: string[];
  exposeHeaders: string[];
  allowMethods: string | null;
  allowOrigin: string | null;
}

interface CorsAuditResponse {
  shared: {
    allowHeaders: string;
    allowHeadersList: string[];
    allowMethods: string;
    exposeHeaders: string;
  };
  snapshot: {
    generated_at: string;
    total: number;
    counts: { shared: number; inline: number; none: number };
    functions: SnapshotFunction[];
  };
  audit: {
    missing_in_inline: Record<string, string[]>;
    extra_in_inline: Record<string, string[]>;
  };
  meta: { request_id: string; generated_at: string };
}

function contarOcorrencias(registro: Record<string, string[]>) {
  return Object.values(registro).reduce((acc, lista) => acc + lista.length, 0);
}

function ListaDivergencias({
  titulo,
  descricao,
  registro,
}: {
  titulo: string;
  descricao: string;
  registro: Record<string, string[]>;
}) {
  const linhas = Object.entries(registro);
  if (linhas.length === 0) return null;

  return (
    <div className="overflow-hidden rounded-lg border">
      <div className="flex items-center justify-between gap-3 bg-muted/40 px-3 py-2">
        <div className="min-w-0">
          <p className="text-sm font-medium">{titulo}</p>
          <p className="text-xs text-muted-foreground">{descricao}</p>
        </div>
        <span className="shrink-0 text-xs text-muted-foreground">
          {contarOcorrencias(registro)} ocorrência(s)
        </span>
      </div>
      <ul className="divide-y">
        {linhas.map(([cabecalho, funcoes]) => (
          <li key={cabecalho} className="flex items-start gap-3 px-3 py-2 text-sm">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
            <div className="min-w-0 flex-1">
              <code className="break-all">{cabecalho}</code>
              <div className="mt-0.5 flex flex-wrap gap-1">
                {funcoes.map((fn) => (
                  <Badge key={fn} variant="outline" className="text-[10px]">
                    {fn}
                  </Badge>
                ))}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CorsAuditPanel() {
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<CorsAuditResponse | null>(null);

  const run = async () => {
    setLoading(true);
    try {
      const { data: resp, error } = await invokeEdge<CorsAuditResponse>('cors-audit', {
        op: 'cors-audit.run',
      });
      if (error) throw new Error(error.message);
      setData(resp ?? null);
      const divergencias =
        contarOcorrencias(resp?.audit.missing_in_inline ?? {}) +
        contarOcorrencias(resp?.audit.extra_in_inline ?? {});
      if (divergencias === 0) {
        toast.success(`Nenhuma divergência em ${resp?.snapshot.total ?? 0} funções ✅`);
      } else {
        toast.error(`${divergencias} divergência(s) de CORS encontradas ❌`);
      }
    } catch (e) {
      toast.error(`Falha ao executar auditoria de CORS: ${toErrorMessage(e)}`);
    } finally {
      setLoading(false);
    }
  };

  const faltando = data ? contarOcorrencias(data.audit.missing_in_inline) : 0;
  const sobrando = data ? contarOcorrencias(data.audit.extra_in_inline) : 0;
  const total = faltando + sobrando;

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Globe className="h-5 w-5 text-primary" />
            Auditoria de CORS — Edge Functions
          </CardTitle>
          <CardDescription>
            Compara os cabeçalhos aceitos por cada função que define CORS por conta própria com a
            configuração compartilhada. Divergência aqui derruba chamadas do navegador em produção.
          </CardDescription>
        </div>
        <Button onClick={run} disabled={loading} size="sm" data-testid="executar-auditoria-cors">
          {loading ? (
            <Loader2 className="mr-1 h-4 w-4 animate-spin" />
          ) : (
            <Play className="mr-1 h-4 w-4" />
          )}
          Executar
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {data && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Badge variant={total === 0 ? 'default' : 'destructive'}>
              {total === 0 ? 'Sem divergências' : `${total} divergência(s)`}
            </Badge>
            <Badge variant="outline">{data.snapshot.total} funções</Badge>
            <span className="text-muted-foreground">
              compartilhado: {data.snapshot.counts.shared} · próprio:{' '}
              {data.snapshot.counts.inline} · sem CORS: {data.snapshot.counts.none}
            </span>
            <span className="text-muted-foreground">
              snapshot: {new Date(data.snapshot.generated_at).toLocaleString()}
            </span>
          </div>
        )}

        {data && total === 0 && (
          <div className="flex items-start gap-3 rounded-lg border px-3 py-2 text-sm">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>
              Toda função com CORS próprio aceita os mesmos cabeçalhos da configuração
              compartilhada.
            </span>
          </div>
        )}

        {data && (
          <>
            <ListaDivergencias
              titulo="Cabeçalhos faltando"
              descricao="A função não aceita um cabeçalho que o padrão compartilhado envia (prefixo expose: = cabeçalho não exposto na resposta)."
              registro={data.audit.missing_in_inline}
            />
            <ListaDivergencias
              titulo="Cabeçalhos extras"
              descricao="A função aceita um cabeçalho que não existe no padrão compartilhado."
              registro={data.audit.extra_in_inline}
            />
          </>
        )}

        {!data && !loading && (
          <p className="text-sm text-muted-foreground">
            Clique em "Executar" para comparar o CORS de cada edge function com o padrão
            compartilhado.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
