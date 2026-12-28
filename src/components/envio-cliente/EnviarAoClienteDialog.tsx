/**
 * "Enviar ao cliente": a mesma tela para a imagem do Magic Up, a revista e o orçamento.
 * O vendedor escolhe contato, canal e cadência uma vez; o Gifts só registra o pedido.
 *
 * Deixe montado depois de aberto: fechar não apaga o que foi preenchido.
 */
import { useRef, useState } from 'react';
import { Loader2, Send } from 'lucide-react';
import { toast } from 'sonner';
import { CompanyContactSelector } from '@/components/quotes/CompanyContactSelector';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useClientContacts } from '@/hooks/crm/useClientContacts';
import {
  useCadenciasDoChampions,
  useCanaisDoVendedor,
  useSituacaoEnvios,
} from '@/hooks/envio-cliente/useEnvioCliente';
import { AVISO_INDISPONIVEL, emitirEnvio } from '@/lib/envio-cliente/emissao';
import {
  type CanalEnvio,
  impedimentoDoCanal,
  MAX_MENSAGEM,
  mensagemPadrao,
  NOME_CANAL,
  type TipoMaterial,
} from '@/lib/envio-cliente/regras';
import { SituacaoEnvios } from './SituacaoEnvios';

const PADRAO = 'padrao';
const CANAIS: CanalEnvio[] = ['whatsapp', 'email'];

export interface EnviarAoClienteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tipo: TipoMaterial;
  materialId: string;
  titulo: string;
  empresaInicial?: string | null;
  contatoInicial?: string | null;
  /** Orçamento: a empresa é a do próprio orçamento, só o contato se escolhe. */
  empresaFixa?: boolean;
  /** Ausente na revista: o vendedor anexa o PDF que salvou da impressão. */
  arquivo?: () => Promise<Blob>;
  /** Por que o arquivo ainda não pode ser gerado. */
  aguarde?: string | null;
  linkImpressao?: string;
  onEnviado?: () => void;
}

export function EnviarAoClienteDialog({
  open,
  onOpenChange,
  tipo,
  materialId,
  titulo,
  empresaInicial,
  contatoInicial,
  empresaFixa = false,
  arquivo,
  aguarde,
  linkImpressao,
  onEnviado,
}: EnviarAoClienteProps) {
  const [empresaId, setEmpresaId] = useState(empresaInicial ?? '');
  const [contatoId, setContatoId] = useState(contatoInicial ?? '');
  const [marcados, setMarcados] = useState<CanalEnvio[]>(['whatsapp']);
  const [cadenciaId, setCadenciaId] = useState(PADRAO);
  const [mensagem, setMensagem] = useState(() => mensagemPadrao(tipo, titulo));
  const [pdf, setPdf] = useState<File | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [registrado, setRegistrado] = useState<string | null>(null);
  const emCurso = useRef(false);
  const pedido = useRef<{ assinatura: string; envioId: string } | null>(null);

  const contatos = useClientContacts(open ? empresaId || undefined : undefined);
  const contato = contatos.data?.find((c) => c.id === contatoId);
  const doVendedor = useCanaisDoVendedor(open);
  const cadencias = useCadenciasDoChampions(open);
  const situacao = useSituacaoEnvios(tipo, materialId, open);

  const indisponivel = situacao.data === null;
  const impedimentos = new Map<CanalEnvio, string | null>(
    CANAIS.map((c) => [c, impedimentoDoCanal(c, contato, doVendedor.data)]),
  );
  const canais = marcados.filter((c) => !impedimentos.get(c)).sort();
  const assinatura = JSON.stringify([
    contatoId,
    canais,
    cadenciaId,
    mensagem,
    pdf?.name,
    pdf?.size,
    pdf?.lastModified,
  ]);
  const jaPedido = registrado === assinatura;
  const temArquivo = !!arquivo || !!pdf;
  const pronto =
    !!empresaId &&
    !!contatoId &&
    canais.length > 0 &&
    temArquivo &&
    !aguarde &&
    !indisponivel &&
    !enviando &&
    !jaPedido;

  const enviar = async () => {
    const gerar = arquivo ?? (pdf ? () => Promise.resolve(pdf) : null);
    if (!gerar || emCurso.current) return;
    emCurso.current = true;
    if (pedido.current?.assinatura !== assinatura) {
      pedido.current = { assinatura, envioId: crypto.randomUUID() };
    }
    setEnviando(true);
    setAviso(null);
    const resultado = await emitirEnvio({
      envioId: pedido.current.envioId,
      tipo,
      materialId,
      empresaId,
      contatoId,
      canais,
      cadencia: cadencias.data?.find((c) => c.id === cadenciaId) ?? null,
      titulo: titulo.slice(0, 200),
      mensagem,
      nomeArquivo: titulo,
      arquivo: gerar,
    });
    emCurso.current = false;
    setEnviando(false);
    if (!resultado.ok) {
      setAviso(resultado.aviso);
      return;
    }
    setRegistrado(assinatura);
    onEnviado?.();
    toast.success('Pedido de envio registrado', {
      description: 'A situação de cada canal aparece nesta tela.',
    });
    await situacao.refetch();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Enviar ao cliente</DialogTitle>
          <DialogDescription>{titulo}</DialogDescription>
        </DialogHeader>

        {indisponivel && (
          <p role="status" className="rounded-md border border-border bg-muted p-2 text-sm">
            {AVISO_INDISPONIVEL}
          </p>
        )}

        <div className="space-y-4">
          {empresaFixa ? (
            <div className="space-y-1.5">
              <Label htmlFor="envio-contato">Contato</Label>
              <Select value={contatoId} onValueChange={setContatoId} disabled={enviando}>
                <SelectTrigger id="envio-contato">
                  <SelectValue
                    placeholder={empresaId ? 'Escolha o contato' : 'Orçamento sem empresa'}
                  />
                </SelectTrigger>
                <SelectContent>
                  {(contatos.data ?? []).map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <CompanyContactSelector
              companyId={empresaId}
              contactId={contatoId}
              onCompanyChange={setEmpresaId}
              onContactChange={setContatoId}
            />
          )}

          <fieldset className="space-y-2">
            <legend className="mb-1 text-sm font-medium">Por onde enviar</legend>
            {CANAIS.map((canal) => {
              const impedimento = impedimentos.get(canal);
              return (
                <Label
                  key={canal}
                  htmlFor={`envio-canal-${canal}`}
                  className="flex items-center gap-2 font-normal"
                >
                  <Checkbox
                    id={`envio-canal-${canal}`}
                    checked={canais.includes(canal)}
                    disabled={!!impedimento || enviando}
                    onCheckedChange={(v) =>
                      setMarcados((antes) =>
                        v === true ? [...antes, canal] : antes.filter((c) => c !== canal),
                      )
                    }
                  />
                  {NOME_CANAL[canal]}
                  {impedimento && (
                    <span className="text-xs text-muted-foreground">({impedimento})</span>
                  )}
                </Label>
              );
            })}
          </fieldset>

          <div className="space-y-1.5">
            <Label htmlFor="envio-cadencia">Cadência de follow-up</Label>
            <Select value={cadenciaId} onValueChange={setCadenciaId} disabled={enviando}>
              <SelectTrigger id="envio-cadencia">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={PADRAO}>Padrão</SelectItem>
                {(cadencias.data ?? []).map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {!arquivo && (
            <div className="space-y-1.5">
              <Label htmlFor="envio-pdf">PDF da revista</Label>
              <Input
                id="envio-pdf"
                type="file"
                accept="application/pdf"
                disabled={enviando}
                onChange={(e) => {
                  setPdf(e.target.files?.[0] ?? null);
                  setAviso(null);
                }}
              />
              <p className="text-xs text-muted-foreground">
                {pdf ? `Anexado: ${pdf.name}. ` : ''}
                Salve a revista em PDF pela impressão do navegador e anexe aqui (até 16 MB).{' '}
                {linkImpressao && (
                  <a href={linkImpressao} target="_blank" rel="noreferrer" className="underline">
                    Abrir a versão de impressão
                  </a>
                )}
              </p>
            </div>
          )}

          {tipo === 'orcamento' ? (
            <p className="text-sm text-muted-foreground">
              O cliente recebe o PDF do orçamento. O texto que acompanha é o do Champions.
            </p>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="envio-mensagem">Mensagem</Label>
              <Textarea
                id="envio-mensagem"
                value={mensagem}
                maxLength={MAX_MENSAGEM}
                rows={3}
                disabled={enviando}
                onChange={(e) => setMensagem(e.target.value)}
              />
              <p className="text-xs font-medium">Como o cliente vê</p>
              <div
                data-testid="envio-previa"
                className="whitespace-pre-wrap rounded-lg bg-muted p-2.5 text-sm"
              >
                {mensagem.trim() || '(sem texto, só o arquivo)'}
                <span className="mt-1 block text-xs text-muted-foreground">
                  Anexo: {pdf?.name ?? (arquivo ? titulo : 'PDF ainda não anexado')}
                </span>
              </div>
            </div>
          )}

          <SituacaoEnvios
            envios={situacao.data ?? []}
            nomeDoContato={(id) => contatos.data?.find((c) => c.id === id)?.name}
          />

          {(aviso ?? aguarde) && (
            <p role="alert" className="text-sm text-destructive">
              {aviso ?? aguarde}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
          <Button
            onClick={() => {
              enviar().catch(() => undefined);
            }}
            disabled={!pronto}
          >
            {enviando ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="mr-2 h-4 w-4" aria-hidden="true" />
            )}
            {jaPedido ? 'Pedido registrado' : 'Enviar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
