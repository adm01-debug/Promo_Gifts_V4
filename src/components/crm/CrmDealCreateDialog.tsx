import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Loader2, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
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
import { useCreateCrmDeal } from '@/hooks/crm/useCrmDeals';
<<<<<<< HEAD
import {
  CRM_DEAL_STAGE_LABELS,
  CRM_DEAL_STAGE_ORDER,
  isCrmDealStage,
  type CrmDealStage,
} from '@/types/crmDeals';
=======
import { CRM_DEAL_STAGE_LABELS, CRM_DEAL_STAGE_ORDER, type CrmDealStage } from '@/types/crmDeals';
>>>>>>> 331711adfa (feat(crm): negócio aberto direto no funil, sem orçamento)

/**
 * Abre um negócio direto no CRM, sem orçamento — o "negócio avulso" que antes
 * só existia no Bitrix24 (prospecção, indicação, renovação). O caminho do
 * orçamento continua sendo o botão "Enviar ao CRM" na tela do orçamento.
 */
export function CrmDealCreateDialog() {
  const navigate = useNavigate();
  const createDeal = useCreateCrmDeal();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientCompany, setClientCompany] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [amount, setAmount] = useState('');
  const [stage, setStage] = useState<CrmDealStage>('new');

  const reset = () => {
    setTitle('');
    setClientName('');
    setClientCompany('');
    setClientEmail('');
    setClientPhone('');
    setAmount('');
    setStage('new');
    createDeal.reset();
  };

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) reset();
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return;

    const parsedAmount = amount.trim() === '' ? 0 : Number(amount.replace(',', '.'));
    if (Number.isNaN(parsedAmount) || parsedAmount < 0) return;

    createDeal.mutate(
      {
        title: trimmedTitle,
        clientName: clientName.trim() || null,
        clientCompany: clientCompany.trim() || null,
        clientEmail: clientEmail.trim() || null,
        clientPhone: clientPhone.trim() || null,
        amount: parsedAmount,
        stage,
      },
      {
        onSuccess: (result) => {
          setOpen(false);
          reset();
          if (result.deal_id) navigate(`/crm/negocios/${result.deal_id}`);
        },
      },
    );
  };

  const errorMessage =
    createDeal.error instanceof Error
      ? createDeal.error.message
      : 'Não foi possível criar o negócio.';

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button size="sm" data-testid="crm-deal-new">
          <Plus className="mr-1.5 h-4 w-4" />
          Novo negócio
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Novo negócio</DialogTitle>
          <DialogDescription>
<<<<<<< HEAD
            Abre um negócio sem orçamento vinculado. Para um negócio com proposta, use &quot;Enviar
            ao CRM&quot; na tela do orçamento.
=======
            Abre um negócio sem orçamento vinculado. Para um negócio com proposta, use
            &quot;Enviar ao CRM&quot; na tela do orçamento.
>>>>>>> 331711adfa (feat(crm): negócio aberto direto no funil, sem orçamento)
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3" data-testid="crm-deal-create-form">
          <div className="space-y-1.5">
            <Label htmlFor="crm-deal-title">Título *</Label>
            <Input
              id="crm-deal-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex.: Prospecção — padaria do bairro"
              maxLength={200}
              required
              autoFocus
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="crm-deal-client">Contato</Label>
              <Input
                id="crm-deal-client"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Nome do contato"
                maxLength={160}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="crm-deal-company">Empresa</Label>
              <Input
                id="crm-deal-company"
                value={clientCompany}
                onChange={(e) => setClientCompany(e.target.value)}
                placeholder="Nome da empresa"
                maxLength={160}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="crm-deal-email">E-mail</Label>
              <Input
                id="crm-deal-email"
                type="email"
                value={clientEmail}
                onChange={(e) => setClientEmail(e.target.value)}
                placeholder="contato@empresa.com"
                maxLength={160}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="crm-deal-phone">Telefone</Label>
              <Input
                id="crm-deal-phone"
                value={clientPhone}
                onChange={(e) => setClientPhone(e.target.value)}
                placeholder="(11) 90000-0000"
                maxLength={40}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="crm-deal-amount">Valor previsto (R$)</Label>
              <Input
                id="crm-deal-amount"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0,00"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="crm-deal-stage">Etapa</Label>
<<<<<<< HEAD
              <Select value={stage} onValueChange={(v) => isCrmDealStage(v) && setStage(v)}>
=======
              <Select value={stage} onValueChange={(v) => setStage(v as CrmDealStage)}>
>>>>>>> 331711adfa (feat(crm): negócio aberto direto no funil, sem orçamento)
                <SelectTrigger id="crm-deal-stage">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CRM_DEAL_STAGE_ORDER.map((s) => (
                    <SelectItem key={s} value={s}>
                      {CRM_DEAL_STAGE_LABELS[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {createDeal.isError && (
            <div
              className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-2 text-sm text-destructive"
              role="alert"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={createDeal.isPending}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={createDeal.isPending || !title.trim()}
              data-testid="crm-deal-create-submit"
            >
              {createDeal.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              Criar negócio
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
<<<<<<< HEAD
}
=======
}
>>>>>>> 331711adfa (feat(crm): negócio aberto direto no funil, sem orçamento)
